export function validRecoveryPassword(password:string):boolean {
  return password.trim().length>0 && Array.from(password).length>=15 && new TextEncoder().encode(password).length<=72;
}
