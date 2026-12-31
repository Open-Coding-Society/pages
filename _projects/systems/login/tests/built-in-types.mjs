import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// data/account_types.yml as the page gets it: Jekyll reads the YAML and login.md passes it on as JSON.
export const BUILT_IN_TYPES = JSON.parse(execFileSync('ruby', [
  '-ryaml', '-rjson', '-e', 'puts JSON.generate(YAML.safe_load(File.read(ARGV[0], encoding: "UTF-8")))',
  fileURLToPath(new URL('../data/account_types.yml', import.meta.url)),
], { encoding: 'utf8' }));
