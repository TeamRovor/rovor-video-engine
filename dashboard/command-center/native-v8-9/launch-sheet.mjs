// Reviewed static template only. Never interpolate job or document contents.
const sheet = `<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Website launch sign-off | ROVOR Digital</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#e9eff5;color:#112943;font:16px/1.45 system-ui}main{max-width:780px;margin:4vw auto;background:white;padding:clamp(18px,5vw,50px);border-radius:22px}header{border-top:5px solid #097971;padding-top:16px;font:bold 12px system-ui;letter-spacing:.18em;color:#056860}h1{font-size:clamp(26px,5vw,40px);letter-spacing:-.045em;margin:14px 0 4px}p{margin:0 0 16px;color:#476178}section{display:grid;grid-template-columns:2fr 1fr;gap:16px}fieldset{border:0;border-top:1px solid #b7c7d4;padding:6px 0;margin:18px 0 0;min-width:0}legend{color:#046e68;padding:0 12px 0 0;font-weight:700}label{display:block;padding:6px 0}input,div[contenteditable]{font:inherit;color:inherit;border:1px solid #9eb4c6;border-radius:6px;padding:8px;width:100%;min-width:0}input[type=radio],input[type=checkbox]{width:18px;height:18px;vertical-align:middle;margin:0 9px 2px 0;accent-color:#06766c}div[contenteditable]{min-height:72px;overflow-wrap:anywhere}small{color:#476178}@media(max-width:550px){section{grid-template-columns:1fr;gap:0}main{margin:0}}@media print{body{background:white;font-size:11pt}main{margin:0;padding:0;max-width:none}label{padding:3px 0}h1{font-size:22pt}fieldset,section{break-inside:avoid}small{display:none}section{grid-template-columns:2fr 1fr;gap:12px}}
</style><body><main><header>ROVOR DIGITAL &nbsp; / &nbsp; WEB SERVICES</header><h1>Website launch sign-off</h1><p>Review the version below. Leave untested items blank and record any exceptions.</p>
<section><label>Business and project<input></label><label>Review date<input type=date></label></section>
<label>Preview URL or version<input></label>
<fieldset><legend>01 &nbsp; Primary customer action</legend><label><input type=radio name=lead>Call the business</label><label><input type=radio name=lead>Request a quote</label></fieldset>
<fieldset><legend>02 &nbsp; Verified checks</legend>
<label><input type=checkbox>Phone layout fits without horizontal scrolling.</label>
<label><input type=checkbox>Desktop navigation, links and service details work as expected.</label>
<label><input type=checkbox>The call button opens the correct number, if included.</label>
<label><input type=checkbox>The form flags missing or invalid details, if included.</label>
<label><input type=checkbox>A test quote reached the agreed inbox, if included.</label>
<label><input type=checkbox>The business approved the copy and has rights to all supplied media.</label>
</fieldset><b id=fix>Open fixes, responsible person and retest notes</b><div role=textbox aria-multiline=true aria-labelledby=fix contenteditable=true></div>
<fieldset><legend>03 &nbsp; Client decision</legend><label><input type=radio name=decision>Approve this version for launch</label><label><input type=radio name=decision>Hold launch pending corrections and another review</label></fieldset>
<section><label>Client representative<input></label><label>Decision date<input type=date></label></section>
<small>Closing the sheet clears all entries. Print or save as PDF before closing. No data is sent or saved automatically.</small></main></body></html>`;

export function installLaunchSheet(host) {
  const panel = host.querySelector('.rw-owner-documents');
  if (!panel || panel.querySelector('[data-launch-sheet]')) return;
  const doc = host.ownerDocument;
  const open = doc.createElement('button');
  open.type = 'button';
  open.dataset.launchSheet = '';
  open.className = 'rw-button rw-primary';
  open.textContent = 'Website launch sign-off';
  open.addEventListener('click', () => {
    const dialog = doc.createElement('dialog');
    dialog.setAttribute('aria-label', open.textContent);
    dialog.style.cssText = 'width:min(880px,96vw);max-width:96vw;padding:0;border:0;border-radius:18px;background:#112943;margin:auto';
    const bar = doc.createElement('div');
    bar.style.cssText = 'display:flex;justify-content:space-between;padding:12px;gap:8px';
    const frame = doc.createElement('iframe');
    frame.title = open.textContent;
    frame.style.cssText = 'width:100%;height:74dvh;border:0;display:block';
    frame.setAttribute('sandbox','allow-same-origin allow-modals');
    const print = open.cloneNode(false);
    print.removeAttribute('data-launch-sheet');
    print.textContent = 'Print / Save PDF';
    print.disabled = true;
    frame.addEventListener('load', () => { print.disabled = false; });
    print.onclick = () => frame.contentWindow.print();
    const close = doc.createElement('button');
    close.type = 'button';
    close.className = 'rw-button';
    close.textContent = 'Close';
    close.onclick = () => dialog.close();
    dialog.addEventListener('close', () => dialog.remove(), {once:true});
    frame.srcdoc = sheet;
    bar.append(print,close);
    dialog.append(bar,frame);
    doc.body.append(dialog);
    dialog.showModal();
  });
  panel.querySelector('h2')?.after(open);
}
