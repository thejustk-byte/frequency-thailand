// Client for the owner-security SQL prototype. It is not a security boundary;
// all authorization and rate limiting must be enforced by the database.
const allowed = Object.freeze({
  enrol: new Set(['passkey_required', 'invalid_format', 'already_enrolled', 'enrolled']),
  unlock: new Set(['passkey_required', 'not_enrolled', 'locked', 'invalid', 'unlocked'])
});
export function createOwnerSecurity(client) {
  if (!client || typeof client.rpc !== 'function') throw new TypeError('Supabase client required');
  async function submit(action, pin) {
    const { data, error } = await client.rpc(`prototype_owner_pin_${action}`, { p_pin: String(pin ?? '') });
    if (error) throw new Error('Owner security is unavailable. Try again later.');
    if (!allowed[action].has(data)) throw new Error('Unexpected owner-security response.');
    return data;
  }
  return Object.freeze({
    // Deliberately send malformed guesses to the server too: client-side
    // validation must not let a caller avoid the server-side attempt counter.
    enrol: pin => submit('enrol', pin),
    unlock: pin => submit('unlock', pin),
    async authorized() {
      const { data, error } = await client.rpc('prototype_owner_admin_authorized');
      if (error || typeof data !== 'boolean') throw new Error('Owner security is unavailable. Try again later.');
      return data;
    }
  });
}
