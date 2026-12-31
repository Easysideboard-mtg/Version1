import {pbkdf2} from '@noble/hashes/pbkdf2.js';
import {sha512} from '@noble/hashes/sha2.js';
export function derive(password,salt,iterations){
 return pbkdf2(sha512,password,salt,{c:iterations,dkLen:32});
}
