// Read-only probe of the configured Groomio Supabase project, using only the publishable key.
// It reads public salon and hairstyle listings and confirms private data stays unreachable.
// It never prints the project URL, keys or any record.
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';
import { parseSupabaseConfiguration } from '../src/lib/supabase/config.ts';

const rootEnvironment = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(rootEnvironment)) loadEnvFile(rootEnvironment);
const result = parseSupabaseConfiguration(process.env.EXPO_PUBLIC_SUPABASE_URL, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

class Check extends Error {}
const fail = message => { throw new Check(message); };

if (!result.configuration) {
  console.error(result.error);
  process.exitCode = 1;
} else {
  const { url, publishableKey } = result.configuration;
  const get = (path, headers = {}) => fetch(`${url}${path}`, { headers: { apikey: publishableKey, ...headers }, signal: AbortSignal.timeout(15000) });
  const rpc = (name, body = {}) => fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { apikey: publishableKey, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000),
  });
  try {
    const settings = await get('/auth/v1/settings');
    if (!settings.ok) fail('The Auth API rejected the configured project URL or publishable key.');
    const auth = await settings.json();
    console.log('PASS: Supabase Auth API reachable with the publishable key.');
    console.log(`Email provider: ${auth.external?.email ? 'enabled' : 'disabled'}. Email confirmation: ${auth.mailer_autoconfirm ? 'disabled' : 'enabled'}.`);

    const salons = await rpc('groomio_salons');
    if (salons.status === 404) fail('The Groomio v2 API is not installed. Apply the supabase/migrations files, then rerun this check.');
    const list = await salons.json();
    if (!salons.ok || !Array.isArray(list)) fail('The public salon listing could not be read.');
    // A service's catalogue code (for example "haircut") is public; any other code or key is not.
    const leaked = (value, parent) => value && typeof value === 'object' && Object.entries(value).some(([name, inner]) =>
      (/^(key|customer_?name|access_key_hash|arrival_code(_hash)?|queue_key)$/i.test(name) || (name === 'code' && parent !== 'services'))
      || leaked(inner, Array.isArray(value) ? parent : name));
    if (leaked(list)) fail('The public salon listing contains private fields.');
    console.log(`PASS: Anonymous discovery lists ${list.length} active salons without private fields.`);

    const styles = await rpc('groomio_hairstyles');
    const catalogue = await styles.json();
    if (!styles.ok || !Array.isArray(catalogue?.styles)) fail('The hairstyle catalogue could not be read.');
    console.log(`PASS: Hairstyle catalogue lists ${catalogue.styles.length} styles in ${catalogue.categories.length} categories.`);

    const ticket = await rpc('groomio_customer', { p_action: 'ticket', p_data: { id: '00000000-0000-4000-8000-000000000000', key: 'AAAAAA' } });
    const ticketBody = await ticket.json();
    if (ticket.ok || ticketBody.message !== 'not_found') fail('A queue entry lookup without its private key was not refused.');
    console.log('PASS: Queue entries cannot be opened without their private key.');

    const hidden = await get('/rest/v1/queue_entries?select=id&limit=0', { 'Accept-Profile': 'groomio_private' });
    const hiddenBody = await hidden.json();
    if (hidden.status !== 406 || hiddenBody.code !== 'PGRST106') fail('The private schema is reachable through the Data API. Review exposed schema settings.');
    console.log('PASS: The private schema is outside the Data API.');
  } catch (error) {
    // Print only our own messages; network errors may contain the project URL.
    console.error(error instanceof Check ? error.message : 'Supabase check could not complete. Check your network and project availability, then try again.');
    process.exitCode = 1;
  }
}
