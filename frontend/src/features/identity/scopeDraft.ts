export type EmployeeScope = {employeeId:number|null;teamEmployeeIds:number[]};
type ScopeDraftResult = {ok:true;value:EmployeeScope}|{ok:false;error:string};
const idError='Employee IDs must be positive decimal whole numbers no greater than 9007199254740991.';
function validId(value:string) {
  return /^[0-9]+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value)>0;
}
export function parseScopeDraft(employee:string,team:string):ScopeDraftResult {
  const linked=employee.trim();const members=team.trim()===''?[]:team.split(',').map(id=>id.trim());
  if (linked!=='' && !validId(linked)) return {ok:false,error:idError};
  if (members.length>100) return {ok:false,error:'Enter at most 100 team employee IDs.'};
  if (members.some(id=>!validId(id))) return {ok:false,error:idError+' Separate team IDs with commas; do not leave empty entries.'};
  return {ok:true,value:{employeeId:linked===''?null:Number(linked),teamEmployeeIds:members.map(Number)}};
}
