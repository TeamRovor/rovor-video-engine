// Protected maintainer findings only: exact current source evidence from
// an independently reproduced product acceptance gap. This is not model
// output, issue text, a queue or runtime write authority.
export const VERIFIED_SOURCE_FINDINGS=Object.freeze([
  {
    "check": "provider-employee-model-navigation-v1",
    "path": "dashboard/command-center/native-v8-9/operator-workspace.mjs",
    "before": "   const inspect=button(doc,['kilo','requesty','clodfree','orcafree'].includes(r.provider)?'View work':r.provider==='bazaarlink'?'Open Ask AI':'View models',()=>{if(['kilo','requesty','clodfree','orcafree'].includes(r.provider)){navigate('work');return;}if(r.provider==='bazaarlink'){navigate('ai');return;}directory.open=true;atlas.select(r.id);inspector.scrollIntoView({block:'start'});},'rw-button rw-inspect');\n   inspect.setAttribute('aria-label',(['kilo','requesty','clodfree','orcafree'].includes(r.provider)?'View work for ':'View models for ')+providerNames[r.provider]);",
    "objective": "Improve provider utilization navigation. If a workforce-only provider row has .rw-employee-model-usage, label its action View model usage, open those existing details and scroll into view. Otherwise keep View work and navigate('work'). Match accessible label to visible text and preserve other providers, controls and no inference."
  }
]);
