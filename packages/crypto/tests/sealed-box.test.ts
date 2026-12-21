import { describe, expect, it } from "vitest";
import {
  exportPrivateKeyJwk,
  exportPublicKeyJwk,
  exportPublicKeySpki,
  generateSealedBoxKeyPair,
  importPrivateKeyJwk,
  importPublicKeyJwk,
  importPublicKeySpki,
  openSealedNote,
  sealOfflineNote,
} from "../src/index.ts";

describe("sealed-box", () => {
  it("seals with public key and opens with matching private key across JWK/SPKI serialization", async () => {
    const pair = await generateSealedBoxKeyPair(2048);
    const pubJwk = await exportPublicKeyJwk(pair.publicKey);
    const privJwk = await exportPrivateKeyJwk(pair.privateKey);
    const pubSpki = await exportPublicKeySpki(pair.publicKey);

    const reimportedPubFromJwk = await importPublicKeyJwk(pubJwk);
    const reimportedPubFromSpki = await importPublicKeySpki(pubSpki);
    const reimportedPriv = await importPrivateKeyJwk(privJwk);

    const note = "Nota offline capturada con la bóveda bloqueada.";
    const sealed1 = await sealOfflineNote(reimportedPubFromJwk, note);
    const sealed2 = await sealOfflineNote(reimportedPubFromSpki, note);

    expect(sealed1.v).toBe(1);
    expect(sealed1.alg).toBe("RSA-OAEP-256+AES-256-GCM");
    expect(await openSealedNote(reimportedPriv, sealed1)).toBe(note);
    expect(await openSealedNote(reimportedPriv, sealed2)).toBe(note);
  });

  it("supports large notes (> 10 KB) via hybrid encryption", async () => {
    const pair = await generateSealedBoxKeyPair(2048);
    const largeText = "Entrada larga de diario — ".repeat(600); // > 15 KB UTF-8

    const sealed = await sealOfflineNote(pair.publicKey, largeText);
    const opened = await openSealedNote(pair.privateKey, sealed);

    expect(opened).toBe(largeText);
    expect(new TextEncoder().encode(opened).byteLength).toBeGreaterThan(10_240);
  });

  it("rejects opening a sealed note with a different private key", async () => {
    const pairA = await generateSealedBoxKeyPair(2048);
    const pairB = await generateSealedBoxKeyPair(2048);

    const sealed = await sealOfflineNote(pairA.publicKey, "solo para A");

    await expect(openSealedNote(pairB.privateKey, sealed)).rejects.toMatchObject({
      name: "CryptoError",
      code: "INVALID_SEALED_BOX",
    });
  });
});
