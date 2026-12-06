// World leaderboard connection (Supabase). Leave both empty to switch the leaderboard off.
// Both values are meant to be public: Project Settings → API in the Supabase dashboard.
// Use the "publishable" key (sb_publishable_…) or the legacy "anon" key, never the secret/service_role key.
export const SUPABASE_URL = 'https://gtiydslwdkudscszthxn.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_qN2Jo9MZhqtZ1Ky4a6D1BQ_BMQWWss6';
// The world leaderboard on its own (feedback keeps working): false hides the WORLD BOARD button and sends no
// scores. Astronauts taken off the board or deleted still have their scores removed from the server.
export const LEADERBOARD = false;
