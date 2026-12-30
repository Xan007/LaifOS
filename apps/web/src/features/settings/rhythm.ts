import { getLocalDateKey, defaultRhythm, planRetention, type Activity, type Rhythm } from '@laifos/core';

const key = 'laifos:rhythm:v1';
export function preferences(): Rhythm {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? '{}');
    const result = {...defaultRhythm};
    for (const field of Object.keys(result) as (keyof Rhythm)[]) {
      const value: unknown = raw[field];
      if (typeof result[field] === 'boolean' ? typeof value === 'boolean'
        : typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value))
        Object.assign(result,{[field]:value});
    }
    return result;
  } catch { return defaultRhythm; }
}

const morningKey = key + ':morningSince';
export function saveRhythm(p: Rhythm) {
  if (!p.morning) localStorage.removeItem(morningKey);
  localStorage.setItem(key, JSON.stringify(p));
  window.dispatchEvent(new Event(key));
}
export const rhythmEvent = key;
export const daily = 'laifos_daily_rhythm', rest = 'laifos_workout_rest', deadlines = 'laifos_deadlines';
export async function plugin() {
  // Resolve the module, never a thenable Capacitor proxy.
  return import('@capacitor/local-notifications');
}

let ready: Promise<void> | undefined;
export function channels() {
  return ready ??= (async () => {
    const { LocalNotifications: api } = await plugin();
    for (const [id,name] of [[daily,'Ritmo diario'],[rest,'Descansos de entreno'],[deadlines,'Pendientes con fecha']]) {
      await api.createChannel({id, name, importance:id===rest?4:3, visibility:0, vibration:id===rest});
    }
    await api.registerActionTypes({types:[{id:'close-day',actions:[
      {id:'today',title:'Abrir hoy',foreground:true},{id:'rest-day',title:'Hoy descanso',foreground:true},
    ]}]});
  })().catch(error => { ready=undefined; throw error; });
}

export async function androidSettings() {
  const {registerPlugin} = await import('@capacitor/core');
  await registerPlugin<{openNotificationSettings():Promise<void>}>('LaifosWidgetBridge').openNotificationSettings();
}

let queue = Promise.resolve();
export function scheduleRhythm(activity: Activity) {
  queue = queue.then(async () => {
    const { LocalNotifications: api } = await plugin();
    const prefs = preferences();
    const pending = await api.getPending();
    const owned = pending.notifications.filter(({id}) => id===4101 || id===4102 || (id>=4200 && id<4260));
    if (owned.length) await api.cancel({notifications:owned.map(({id})=>({id}))});
    if (!prefs.enabled || !prefs.workout) await api.cancel({notifications:[{id:4104}]});
    if (!prefs.enabled || (await api.checkPermissions()).display !== 'granted') return;
    await channels();
    const now = new Date();
    const ledger = key+':slots';
    const previous = JSON.parse(localStorage.getItem(ledger) ?? '[]') as [number,number][];
    const elapsed = previous.filter(([ms]) => ms<=+now && new Date(ms).toDateString()===now.toDateString());
    const morningSince = prefs.morning ? localStorage.getItem(morningKey) ?? getLocalDateKey(now) : undefined;
    if (morningSince) localStorage.setItem(morningKey, morningSince);
    const items = planRetention(now,prefs,{ ...activity, morningSince },elapsed.map(([,slot])=>slot));
    const notifications = items.map(({at,kind,body},i)=>({
      id:4200+i, title:'LaifOS', body, channelId:kind==='deadline'?deadlines:daily,
      actionTypeId:kind==='closing'?'close-day':undefined,
      extra:{action:kind==='deadline'?'pending':kind==='morning'?'morning':'hoy'}, schedule:{at,allowWhileIdle:true},
    }));
    if (notifications.length) await api.schedule({notifications});
    localStorage.setItem(ledger, JSON.stringify([...elapsed,...items.map(({at,kind})=>
      [+at,kind==='morning'?0:kind==='closing'?1:kind==='deadline'?2:3])]));
  }).catch(()=>{ window.dispatchEvent(new Event('laifos:notification-failed')); });
}
