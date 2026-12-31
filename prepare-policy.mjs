// Offline only. Review upstream provenance, license and checksum before changing the pin.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
const sha=value=>createHash('sha256').update(value).digest('hex');
const input=readFileSync(process.argv[2]);
if(sha(input)!=='e9a88f67aafe65496682dc374559ee714e978bee50314767494c3e37a18c9fc8')throw Error('Unexpected SecLists Pwdb snapshot');
const entries=new Set(input.toString().split(/\r?\n/).filter(v=>v.length>=12&&v.length<=256&&!v.includes('\ufffd')).map(sha));
if(entries.size<3000)throw Error('Incomplete policy');
writeFileSync('policy.sha256',[...entries].sort().join('\n')+'\n');
