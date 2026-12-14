import {expect,it} from 'vitest';
import {parseScopeDraft} from '../../../src/features/identity/scopeDraft';
it('preserves blank removal, trims input and converts only exact safe positive decimal IDs',()=>{
 expect(parseScopeDraft('  ',' ')).toEqual({ok:true,value:{employeeId:null,teamEmployeeIds:[]}});
 expect(parseScopeDraft(' 00012 ',' 13 , 9007199254740991,13 ')).toEqual({ok:true,value:{employeeId:12,teamEmployeeIds:[13,9007199254740991,13]}});
 expect(parseScopeDraft('9007199254740991',Array(100).fill('1').join(','))).toEqual({ok:true,value:{employeeId:Number.MAX_SAFE_INTEGER,teamEmployeeIds:Array(100).fill(1)}});
});
it.each(['0','-1','1.5','1e3','0x10','+1','NaN','Infinity','9007199254740992','9007199254740993','x'])('rejects unsafe or non-decimal linked and team ID %s',value=>{
 expect(parseScopeDraft(value,'')).toMatchObject({ok:false,error:expect.stringContaining('positive decimal whole numbers')});
 expect(parseScopeDraft('',value)).toMatchObject({ok:false,error:expect.stringContaining('positive decimal whole numbers')});
});
it.each([',1','1,','1,,2','1, ,2'])('rejects empty team entries %s',value=>{
 expect(parseScopeDraft('',value)).toMatchObject({ok:false,error:expect.stringContaining('empty entries')});
});
it('rejects more than 100 entries without silently truncating them',()=>{
 expect(parseScopeDraft('',Array(101).fill('1').join(','))).toEqual({ok:false,error:'Enter at most 100 team employee IDs.'});
});
