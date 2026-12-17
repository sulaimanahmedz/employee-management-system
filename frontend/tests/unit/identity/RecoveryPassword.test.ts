import {expect,it} from 'vitest';
import {validRecoveryPassword} from '../../../src/features/identity/recoveryPassword';
it('counts Unicode code points and UTF-8 bytes without trimming or truncation',()=>{
 for(const password of ['x'.repeat(15),'x'.repeat(72),'😀'.repeat(18),' '+ 'x'.repeat(14)])expect(validRecoveryPassword(password)).toBe(true);
 for(const password of ['', ' '.repeat(15),'x'.repeat(14),'😀'.repeat(14),'x'.repeat(73),'😀'.repeat(19)])expect(validRecoveryPassword(password)).toBe(false);
});
