// Transport normalization only. Retain the original response and digest;
// the exact source review, zero-cost evidence and scoped write gate remain
// independent. Never infer ACCEPT from prose or a contradictory verdict.
export function walterReviewFormat(raw){
 if(typeof raw!=='string'||!raw.trim()||raw.length>1200)return 'noncanonical';
 const value=raw.trim();
 const lines=value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const explicitEscalate=lines[0]==='ESCALATE'&&lines.length===2;
 if(explicitEscalate)return 'explicit_escalation';
 if(/^ESCALATE\b/u.test(value))return 'escalation_format_invalid';
 let reason=null;
 if(lines[0]==='ACCEPT'&&lines.length===2)reason=lines[1];
 else if(lines.length===1){const match=/^ACCEPT[ \t]*:[ \t]+(.+)$/u.exec(lines[0]);if(match)reason=match[1].trim();}
 if(reason===null||reason.length<8||reason.length>800||/[\x00-\x1f\x7f]|\x60{3}/i.test(reason)||
  /(?:^|[.!?;:]\s+)\s*(?:ESCALATE|REJECT|DENY|FAIL|DO NOT ACCEPT|DO NOT APPLY)\b/i.test(reason)||
  /(?:^|[.!?]\s+)\s*I (?:cannot|do not) (?:accept|recommend|approve)\b/i.test(reason))
  return /^ACCEPT\b/u.test(value)?'accept_format_invalid':'noncanonical';
 return /^ACCEPT\r?\n[^\r\n]{8,800}$/u.test(value)?'exact_accept':'accept_normalizable';
}
export function walterVerdict(raw){
 return ['exact_accept','accept_normalizable'].includes(walterReviewFormat(raw))?'walter_accepted':'walter_escalated';
}
