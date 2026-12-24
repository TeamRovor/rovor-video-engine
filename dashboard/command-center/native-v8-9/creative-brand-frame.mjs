// Exact public tracked ROVOR logo path geometry, not AI-generated logo art.
// Source: dashboard/command-center/rovor-mark.svg; pinned Git blob.
export const ROVOR_MARK_BLOB='c83fab90adc79a2146f209509b505318f8274c82';
export const ROVOR_MARK_VIEWBOX=Object.freeze([837,601]);
export const ROVOR_MARK_PATHS=Object.freeze(["M 1 0 L 1 151 L 552 151 L 553 152 L 563 154 L 573 159 L 587 172 L 596 188 L 599 198 L 599 203 L 600 204 L 600 224 L 599 225 L 599 230 L 596 240 L 590 252 L 582 262 L 574 269 L 563 275 L 553 278 L 546 278 L 545 279 L 299 278 L 345 337 L 370 371 L 374 375 L 389 396 L 393 400 L 441 465 L 445 469 L 447 473 L 480 516 L 479 518 L 405 518 L 400 513 L 383 489 L 379 485 L 371 473 L 349 445 L 347 441 L 331 421 L 323 409 L 316 401 L 314 397 L 246 307 L 236 296 L 223 287 L 221 287 L 210 282 L 207 282 L 202 280 L 196 280 L 195 279 L 31 278 L 1 320 L 1 457 L 0 458 L 0 461 L 1 462 L 1 514 L 0 515 L 0 540 L 1 541 L 1 547 L 4 556 L 11 566 L 17 571 L 28 577 L 34 579 L 38 579 L 39 580 L 85 580 L 83 576 L 83 573 L 81 568 L 81 563 L 80 562 L 80 554 L 79 553 L 80 536 L 81 535 L 81 530 L 85 517 L 92 502 L 96 496 L 109 481 L 125 469 L 137 463 L 149 459 L 157 458 L 158 457 L 175 456 L 176 457 L 185 457 L 186 458 L 198 460 L 209 465 L 211 465 L 213 467 L 218 469 L 229 477 L 237 485 L 246 497 L 252 508 L 252 510 L 257 521 L 259 534 L 260 535 L 260 545 L 261 546 L 259 568 L 253 586 L 520 586 L 516 576 L 514 563 L 513 562 L 513 550 L 512 549 L 513 547 L 513 537 L 514 536 L 514 532 L 515 531 L 515 527 L 517 523 L 517 520 L 519 517 L 521 510 L 530 495 L 548 476 L 568 464 L 582 459 L 590 458 L 591 457 L 609 456 L 610 457 L 624 458 L 640 463 L 659 474 L 669 483 L 677 493 L 688 513 L 692 525 L 693 534 L 694 535 L 695 556 L 694 557 L 694 564 L 693 565 L 693 569 L 692 570 L 692 574 L 690 580 L 680 600 L 836 600 L 835 597 L 812 567 L 810 563 L 741 472 L 664 377 L 665 374 L 686 363 L 706 348 L 726 329 L 743 308 L 757 285 L 757 283 L 765 267 L 773 241 L 775 226 L 776 225 L 776 217 L 777 216 L 778 189 L 777 188 L 776 168 L 775 167 L 775 162 L 774 161 L 772 146 L 761 113 L 750 91 L 736 70 L 717 49 L 700 35 L 683 24 L 655 11 L 631 4 L 621 3 L 620 2 L 614 2 L 613 1 L 605 1 L 604 0 Z","M 595 488 L 581 492 L 571 497 L 564 502 L 553 514 L 546 527 L 543 536 L 543 540 L 542 541 L 542 559 L 543 560 L 543 565 L 546 574 L 551 584 L 555 590 L 564 599 L 571 604 L 588 611 L 592 611 L 593 612 L 612 612 L 633 605 L 642 599 L 653 588 L 657 582 L 664 566 L 665 558 L 666 557 L 666 542 L 665 541 L 665 536 L 663 532 L 663 529 L 660 524 L 660 522 L 653 511 L 643 501 L 636 496 L 619 489 L 615 489 L 614 488 Z","M 161 488 L 147 492 L 137 497 L 123 509 L 116 519 L 110 533 L 109 541 L 108 542 L 108 558 L 109 559 L 109 564 L 112 574 L 117 584 L 122 591 L 131 600 L 145 608 L 154 611 L 158 611 L 159 612 L 177 612 L 178 611 L 183 611 L 200 604 L 210 597 L 220 586 L 226 576 L 231 560 L 231 554 L 232 553 L 231 538 L 227 525 L 223 517 L 218 510 L 208 500 L 194 492 L 185 489 L 181 489 L 180 488 Z"]);
// Render the original viewBox with a uniform scale and its original clipping.
export function drawOfficialMark(ctx,Path2DType,box){
 if(typeof Path2DType!=='function'||!ctx||![box?.x,box?.y,box?.width,box?.height].every(Number.isFinite)||box.width<=0||box.height<=0)throw Error('brand_mark_unavailable');
 const [w,h]=ROVOR_MARK_VIEWBOX,scale=Math.min(box.width/w,box.height/h);
 ctx.save();
 try{
  ctx.translate(box.x+(box.width-w*scale)/2,box.y+(box.height-h*scale)/2);ctx.scale(scale,scale);
  ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();ctx.fillStyle='#ffffff';
  for(const path of ROVOR_MARK_PATHS)ctx.fill(new Path2DType(path));
 }finally{ctx.restore();}
}

const CONCEPT_EXPORT_FRAMES=Object.freeze({square:[1080,1080],portrait:[1080,1920],landscape:[1920,1080]});
// Fit, never crop: the original picture and its watermark remain visible.
// Output pixels are not newly AI-generated detail.
export function conceptExportGeometry(width,height,frame,branded=false){
 if(!Number.isSafeInteger(width)||width<32||width>768||!Number.isSafeInteger(height)||height<32||height>768||
    typeof frame!=='string'||!Object.hasOwn(CONCEPT_EXPORT_FRAMES,frame))return null;
 const [outWidth,outHeight]=CONCEPT_EXPORT_FRAMES[frame];
 // Branding reserves its OWN strip; never overlay, crop, stretch or remove
 // pixels from the original concept or an existing image watermark.
 const band=branded===true?Math.round(Math.min(outWidth,outHeight)*0.12):0,availableHeight=outHeight-band;
 const scale=Math.min(outWidth/width,availableHeight/height),drawWidth=Math.min(outWidth,Math.round(width*scale)),drawHeight=Math.min(availableHeight,Math.round(height*scale));
 const geometry={width:outWidth,height:outHeight,drawWidth,drawHeight,x:Math.floor((outWidth-drawWidth)/2),y:Math.floor((availableHeight-drawHeight)/2)};
 if(band){const pad=Math.round(band*0.30),markHeight=Math.round(band*0.57),markWidth=Math.round(markHeight*837/601);
  geometry.brand={y:availableHeight,height:band,mark:{x:pad,y:availableHeight+Math.floor((band-markHeight)/2),width:markWidth,height:markHeight},labelX:pad+markWidth+Math.round(band*0.22),labelY:availableHeight+Math.floor(band/2),fontSize:Math.round(band*0.28)};
 }
 return geometry;
}

