import { generateTotpCode } from "@laifos/crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import { allowAttempt, authRateLimiter } from "../src/security/rate-limit.ts";
import { encryptTotpSecret, decryptTotpSecret, hashToken } from "../src/security/server-crypto.ts";
import { createTestEnv } from "./mock-env.ts";

const authVerifier = "A".repeat(43);
const envelope = {v:1,alg:"AES-256-GCM",iv:"A".repeat(16),ct:"B".repeat(24)};
const now = new Date().toISOString();
const record = (id:string) => ({id,entityType:"journal_entry",baseVersion:0,version:1,updatedAt:now,deletedAt:null,envelope});

async function fixture() {
  const {env,db} = await createTestEnv();
  const app = createApp();
  const ip = crypto.randomUUID();
  function send(path:string, token?:string, body?:unknown, method=body ? "POST":"GET",origin="https://app.test") {
    const headers = new Headers({"Content-Type":"application/json",Origin:origin,"CF-Connecting-IP":ip});
    if (token) headers.set("Authorization","Bearer " + token);
    return app.fetch(new Request("https://api.test/api/v1/"+path,{
      method,headers,body:body instanceof Uint8Array ? new Uint8Array(body) : JSON.stringify(body),
    }),env);
  }
  function register(accountKey=crypto.randomUUID()) {
    return send("auth/register",undefined,{
      accountKey,vaultId:crypto.randomUUID(),authVerifier,salt:"A".repeat(22),sealedBoxPublicKey:"B".repeat(64),
      kdfParams:{v:1,alg:"argon2id",memorySize:65536,iterations:3,parallelism:1},
    });
  }
  async function session(account=crypto.randomUUID()) {
    const res = await register(account);
    expect(res.status).toBe(201);
    return res.json<{token:string;sealedUploadToken:string}>();
  }
  return {env,db,send,register,session};
}

afterEach(()=>{vi.unstubAllGlobals();});

describe("D1 and R2 integrity",()=>{
  it("serializes registration in personal mode and hides pre-login metadata",async()=>{
    const {register,send,env} = await fixture();
    env.SINGLE_USER_MODE="true";
    const results = await Promise.all([register(),register()]);
    expect(results.map(r=>r.status).sort()).toEqual([201,403]);
    const params = () => send("auth/params",undefined,{accountKey:"missing"});
    const a = await (await params()).json<object>();
    expect(a).toEqual(await (await params()).json());
    expect(Object.keys(a).sort()).toEqual(["kdfParams","salt"]);
  });

  it("persists attempts after the isolate loses its cache",async()=>{
    const {db}=await fixture();
    const key=crypto.randomUUID();
    expect(await allowAttempt(db,key,1)).toBe(true);
    authRateLimiter.reset(await hashToken(key));
    expect(await allowAttempt(db,key,1)).toBe(false);
  });

  it("consumes each step and each recovery code once under concurrent login",async()=>{
    const {session,send}=await fixture();
    const accountKey=crypto.randomUUID();
    const {token}=await session(accountKey);
    const {secret}=await (await send("auth/totp/setup",token,{})).json<{secret:string}>();
    const code=await generateTotpCode(secret);
    const verify=await send("auth/totp/verify",token,{secret,code});
    const {recoveryCodes}=await verify.json<{recoveryCodes:string[]}>();
    const login=(factor:object)=>send("auth/login",undefined,{accountKey,authVerifier,...factor});
    expect((await login({totpCode:code})).status).toBe(401);
    const next=await generateTotpCode(secret,Date.now()+30000);
    for (const factor of [{totpCode:next},{recoveryCode:recoveryCodes[0]}]) {
      const responses=await Promise.all([login(factor),login(factor)]);
      expect(responses.map(r=>r.status).sort()).toEqual([200,401]);
    }
    expect((await send("auth/totp/verify",token,{secret,code})).status).toBe(409);
  });

  it("isolates equal IDs and rejects sealed access outside uploads",async()=>{
    const {session,send,db}=await fixture();
    const {token,sealedUploadToken:limited}=await session();
    const other=await session();
    for (const path of ["auth/sessions","sealed","sync/pull","blobs/valid_id"])
      expect((await send(path,limited)).status).toBe(403);
    for (const path of ["sync/push","relay/ai","relay/media","auth/totp/setup","auth/totp/verify",
      "auth/totp/disable","auth/rotate-verifier","auth/logout"])
      expect((await send(path,limited,{})).status).toBe(403);
    const id=crypto.randomUUID();
    const sealedBox={v:1,alg:"RSA-OAEP-256+AES-256-GCM",wrappedKey:"A".repeat(342),payload:envelope};
    for (const key of [limited,other.sealedUploadToken])
      expect((await send("sealed",key,{id,createdAt:now,sealedBox})).status).toBe(201);
    expect((await db.prepare("SELECT * FROM sealed_queue").all()).results).toHaveLength(2);
    for (const [key,value] of [[token,1],[other.token,2]] as const)
      expect((await send("blobs/valid_id",key,new Uint8Array([value]),"PUT")).status).toBe(201);
    expect((await db.prepare("SELECT * FROM blobs_meta").all()).results).toHaveLength(2);
    expect(new Uint8Array(await (await send("blobs/valid_id",token)).arrayBuffer())[0]).toBe(1);
    expect((await send("blobs/invalid%2Fid",token)).status).toBe(400);
    expect((await send("blobs/valid_id",token,new Uint8Array(5242881),"PUT")).status).toBe(413);
  });

  it("assigns distinct sequences, rejects stale versions and enforces byte and batch bounds",async()=>{
    const {session,send}=await fixture();
    const {token}=await session();
    const push=(records:unknown[])=>send("sync/push",token,{records});
    const responses=await Promise.all(["first","second","third"].map(id=>push([record(id)])));
    expect(responses.map(r=>r.status)).toEqual([200,200,200]);
    const page=await (await send("sync/pull",token)).json<{records:{serverSeq:number}[]}>();
    expect(page.records.map(r=>r.serverSeq)).toEqual([1,2,3]);
    expect((await push([{...record("first"),envelope:{...envelope,ct:"D".repeat(24)}}])).status).toBe(200);
    expect((await push([{...record("large"),envelope:{...envelope,ct:"A".repeat(900001)}}])).status).toBe(400);
    expect((await push(Array.from({length:9},(_,i)=>record(String(i))))).status).toBe(400);
    expect((await send("sync/pull?limit=-1",token)).status).toBe(400);
  });

  it("rejects missing or short keys and authenticates the vault binding",async()=>{
    const {send,env}=await fixture();
    const key=env.SERVER_ENC_KEY;
    const a=await encryptTotpSecret("sample",key,"one");
    expect(a).not.toBe(await encryptTotpSecret("sample",key,"one"));
    await expect(decryptTotpSecret(a,key,"two")).rejects.toThrow();
    for (const value of ["","short"]) {
      env.SERVER_ENC_KEY=value;
      expect((await send("health")).status).toBe(503);
    }
    Reflect.deleteProperty(env,"SERVER_ENC_KEY");
    expect((await send("health")).status).toBe(503);
  });

  it("denies unrelated origins, rejects redirects and forwards only provider headers",async()=>{
    const {session,send}=await fixture();
    const {token}=await session();
    const denied=await send("health",undefined,undefined,"GET","https://other.test");
    expect(denied.status).toBe(403);
    expect(denied.headers.has("Access-Control-Allow-Origin")).toBe(false);
    for (const [header,value] of Object.entries({"Cache-Control":"no-store","Referrer-Policy":"no-referrer",
      "X-Frame-Options":"DENY","X-Content-Type-Options":"nosniff"})) expect(denied.headers.get(header)).toBe(value);
    const upstream=vi.fn<typeof fetch>().mockResolvedValue(new Response("private",{status:302,headers:{Location:"https://other.test"}}));
    vi.stubGlobal("fetch",upstream);
    const url="https://api.openai.com";
    expect((await send("relay/ai",token,{url:url+":8443"})).status).toBe(403);
    const res=await send("relay/ai",token,{url,headers:{"X-Api-Key":"provider",Cookie:"private","CF-Test":"no"}});
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain("private");
    expect(upstream).toHaveBeenCalledOnce();
    const init=upstream.mock.calls[0]?.[1];
    expect(init?.redirect).toBe("manual");
    const forwarded=new Headers(init?.headers);
    expect(forwarded.get("X-Api-Key")).toBe("provider");
    for (const header of ["Cookie","CF-Test","Authorization"]) expect(forwarded.has(header)).toBe(false);
  });
});

it("migrates legacy records with tied sequences above the previous cursor",async()=>{
  const {db} = await createTestEnv(async legacy=>{
    await legacy.prepare(`INSERT INTO vaults(vault_id,account_key,salt,kdf_params_json,
      sealed_box_public_key_json,auth_verifier_hash,server_salt,created_at,updated_at)
      VALUES ('v','account','salt','{}','{}','hash','salt','date','date')`).run();
    await legacy.batch(["a","b","c"].map((id,i)=>legacy.prepare(`INSERT INTO sync_records
      VALUES ('v',?,'journal_entry',1,?,'date',NULL,'{}')`).bind(id,i===2 ? 8 : 2)));
  });
  const rows=await db.prepare("SELECT server_seq FROM sync_records WHERE vault_id='v' ORDER BY server_seq").all<{server_seq:number}>();
  expect(rows.results.map(row=>row.server_seq)).toEqual([8,9,10]);
});
