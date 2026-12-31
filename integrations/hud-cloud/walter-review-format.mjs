// Transport normalization only. Retain the original response and digest;
// the exact source review, zero-cost evidence and scoped write gate remain
// independent. Never infer ACCEPT from prose or a contradictory verdict.
const reviewLines=value=>value.trim().split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
function escalationReason(lines){
 if(lines[0]==='ESCALATE'&&lines.length===2)return lines[1];
 // Some free providers collapse the required two lines to a single label.
 // Accept only an explicit, bounded reason; never turn it into ACCEPT.
 if(lines.length!==1)return null;
 const match=/^ESCALATE[ \t]*:[ \t]+(.+)$/u.exec(lines[0]);
 const reason=match?.[1]?.trim();
 return reason&&reason.length>=8&&reason.length<=800&&!/[\x00-\x1f\x7f]|\x60{3}/u.test(reason)&&!/^ACCEPT\b/u.test(reason)?reason:null;
}
const contradiction=reason=>/(?:^|[.!?;:]\s+)\s*(?:ESCALATE|REJECT|DENY|FAIL|DO NOT ACCEPT|DO NOT APPLY)\b/i.test(reason)||
 /(?:^|[.!?]\s+)\s*I (?:cannot|do not) (?:accept|recommend|approve)\b/i.test(reason);
// Period and dash forms are common single-line collapses of a real ACCEPT.
// They stay fail-closed on hedges, objections and mixed verdicts.
const strictAcceptContradiction=reason=>contradiction(reason)||
 /\b(?:only if|unless|except(?:\s+that)?|not warranted|cannot accept|do not accept|should not|must not|needs? (?:a |the )?correction|incomplete|unsafe|objection|missing|however)\b/i.test(reason)||
 /\bbut\b/i.test(reason)||
 /\b(?:ACCEPT|ESCALATE)\b/.test(reason);
const whitelistAccept=/^ACCEPT ((?:The|This) (?:change|edit)\b.*)$/u;
function acceptReason(lines){
 if(lines[0]==='ACCEPT'&&lines.length===2)return {reason:lines[1],strict:false};
 if(lines.length!==1)return null;
 const colon=/^ACCEPT[ \t]*:[ \t]+(.+)$/u.exec(lines[0]);
 if(colon)return {reason:colon[1].trim(),strict:false};
 const period=/^ACCEPT\.[ \t]+(.+)$/u.exec(lines[0]);
 if(period)return {reason:period[1].trim(),strict:true};
 const dash=/^ACCEPT[ \t]*-[ \t]+(.+)$/u.exec(lines[0]);
 if(dash)return {reason:dash[1].trim(),strict:true};
 const listed=whitelistAccept.exec(lines[0]);
 if(listed)return {reason:listed[1].trim(),strict:true};
 return null;
}
function usableAccept(parsed){
 if(!parsed)return null;
 const {reason,strict}=parsed;
 if(reason.length<8||reason.length>800||/[\x00-\x1f\x7f]|\x60{3}/i.test(reason))return null;
 if(strict?strictAcceptContradiction(reason):contradiction(reason))return null;
 return reason;
}
export function walterReviewFormat(raw){
 if(typeof raw!=='string'||!raw.trim()||raw.length>1200)return 'noncanonical';
 const value=raw.trim();
 const lines=reviewLines(value);
 if(escalationReason(lines)!==null)return 'explicit_escalation';
 if(/^ESCALATE\b/u.test(value))return 'escalation_format_invalid';
 const parsed=acceptReason(lines),reason=usableAccept(parsed);
 if(reason===null)
  return /^ACCEPT\b/u.test(value)?'accept_format_invalid':'noncanonical';
 return /^ACCEPT\r?\n[^\r\n]{8,800}$/u.test(value)?'exact_accept':'accept_normalizable';
}
// Interpret the exact stored bytes without changing the receipt or digest.
// All callers must still enforce their own scope, size and safety checks.
export function walterReviewReason(raw){
 const format=walterReviewFormat(raw);
 if(format==='explicit_escalation')return escalationReason(reviewLines(raw));
 if(format==='exact_accept'||format==='accept_normalizable')return usableAccept(acceptReason(reviewLines(raw)));
 return null;
}
export function walterVerdict(raw){
 return ['exact_accept','accept_normalizable'].includes(walterReviewFormat(raw))?'walter_accepted':'walter_escalated';
}
// Stored receipts keep the error_code written at completion. Re-reading the
// bytes may classify a newly allowed form, but a mismatched stored code
// never becomes an applied ACCEPT.
export function walterStoredVerdict(raw,errorCode){
 const verdict=walterVerdict(raw);
 return verdict===errorCode?verdict:null;
}
