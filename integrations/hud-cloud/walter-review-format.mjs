// Transport normalization only. Retain the original response and digest;
// the exact source review, zero-cost evidence and scoped write gate remain
// independent. Never infer ACCEPT from prose or a contradictory verdict.
const reviewLines=value=>value.trim().split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
function escalationReason(lines){
 // Both transport forms must satisfy the same bounded reason contract.
 // Some free providers collapse the required two lines to a single label.
 // Neither form can authorize a correction with an invalid reason.
 const reason=lines[0]==='ESCALATE'&&lines.length===2?lines[1]:
  lines.length===1?/^ESCALATE[ \t]*:[ \t]+(.+)$/u.exec(lines[0])?.[1]?.trim():null;
 return reason&&reason.length>=8&&reason.length<=800&&!/[\x00-\x1f\x7f]|\x60{3}/u.test(reason)&&!/^ACCEPT\b/u.test(reason)?reason:null;
}
function acceptReason(lines){
 if(lines[0]==='ACCEPT'&&lines.length===2)return lines[1];
 if(lines.length===1){const match=/^ACCEPT[ \t]*:[ \t]+(.+)$/u.exec(lines[0]);if(match)return match[1].trim();}
 return null;
}
export function walterReviewFormat(raw){
 if(typeof raw!=='string'||!raw.trim()||raw.length>1200)return 'noncanonical';
 const value=raw.trim();
 const lines=reviewLines(value);
 if(escalationReason(lines)!==null)return 'explicit_escalation';
 if(/^ESCALATE\b/u.test(value))return 'escalation_format_invalid';
 const reason=acceptReason(lines);
 if(reason===null||reason.length<8||reason.length>800||/[\x00-\x1f\x7f]|\x60{3}/i.test(reason)||
  /(?:^|[.!?;:]\s+)\s*(?:ESCALATE|REJECT|DENY|FAIL|DO NOT ACCEPT|DO NOT APPLY)\b/i.test(reason)||
  /(?:^|[.!?]\s+)\s*I (?:cannot|do not) (?:accept|recommend|approve)\b/i.test(reason))
  return /^ACCEPT\b/u.test(value)?'accept_format_invalid':'noncanonical';
 return /^ACCEPT\r?\n[^\r\n]{8,800}$/u.test(value)?'exact_accept':'accept_normalizable';
}
// Interpret the exact stored bytes without changing the receipt or digest.
// All callers must still enforce their own scope, size and safety checks.
export function walterReviewReason(raw){
 const format=walterReviewFormat(raw);
 if(format==='explicit_escalation')return escalationReason(reviewLines(raw));
 if(format==='exact_accept'||format==='accept_normalizable')return acceptReason(reviewLines(raw));
 return null;
}
export function walterVerdict(raw){
 return ['exact_accept','accept_normalizable'].includes(walterReviewFormat(raw))?'walter_accepted':'walter_escalated';
}
