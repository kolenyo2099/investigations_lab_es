// Stands in for the part that connects two browsers while somebody goes through the step-by-step example (../learn/?hrcshare).
// Both browsers of the example are windows on one page. What one of them sends, the other gets through a BroadcastChannel, which never
// leaves the browser. Nothing in this file can reach another device, so the example needs no password. The functions are those of the real part.
const write = (o) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o))));
const read = async (code, type) => {
  const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.trim()), (c) => c.charCodeAt(0))));
  if (o.type !== type || !o.practice) throw new Error('No es el tipo de código correcto'); return o;
};

export default () => ({
  read: (code) => read(code, 'offer'), // what an invite code says: { net, lane, name, size, ... }
  probe: async () => 'practice',
  open(net, { channel }) {
    const me = crypto.randomUUID(), wire = Object.assign(new EventTarget(), { readyState: 'connecting', bufferedAmount: 0, send: (data) => bus.postMessage({ data }) }); let bus, pair;
    const ready = () => { wire.readyState = 'open'; wire.dispatchEvent(new Event('open')); };
    const enter = (room) => { bus = new BroadcastChannel(`hrcshare-practice-${room}`); bus.onmessage = ({ data: m }) => m.hello ? ready() : wire.dispatchEvent(new MessageEvent('message', { data: m.data })); channel(wire); };
    return {
      async invite(info) { enter(me); return write({ type: 'offer', practice: me, net, ...info }); },
      async join(code) {
        const o = await read(code, 'answer'); if (o.practice !== me) throw new Error('Es la respuesta a otra invitación'); pair = [me, o.by];
        setTimeout(() => { bus.postMessage({ hello: true }); ready(); }, 600); // two real browsers need a moment as well
      },
      async reply(invite) { pair = [invite.practice, me]; enter(invite.practice); return write({ type: 'answer', practice: invite.practice, by: me }); },
      pair: () => pair, close: () => bus?.close()
    };
  }
});
