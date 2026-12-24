// Answers only the key address of the invented team. Any other outbound
// request from a hosted Worker fails the test that caused it.
export function fakeTeam({ TEST_KEYS }) {
  globalThis.fetch = async address => {
    if (address !== 'https://qci-test.cloudflareaccess.com/cdn-cgi/access/certs') throw new Error('outbound');
    return Response.json({ keys: JSON.parse(TEST_KEYS) });
  };
}
