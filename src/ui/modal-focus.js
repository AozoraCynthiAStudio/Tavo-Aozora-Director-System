/* Open plugin dialogs without activating a text editor or the mobile keyboard. */
(()=>{
 'use strict';
 const textEditor='textarea,input:not([type]),input:is([type=text],[type=search],[type=tel],[type=url],[type=email],[type=password],[type=number]),[contenteditable]:not([contenteditable=false])';
 const guards=new WeakMap();

 function guardEditors(dialog,target){
  const editors=[...dialog.querySelectorAll(textEditor)];
  const inputModes=new Map(editors.map(editor=>[editor,editor.getAttribute('inputmode')]));
  const listeners=new AbortController();
  const capture={capture:true,signal:listeners.signal};
  for(const editor of editors)editor.setAttribute('inputmode','none');

  function release(){
   listeners.abort();
   for(const [editor,mode] of inputModes){
    if(mode===null)editor.removeAttribute('inputmode');
    else editor.setAttribute('inputmode',mode);
   }
   guards.delete(dialog);
  }

  function activate(event){
   if(!event.isTrusted)return;
   const element=event.target;
   const editor=element.closest(textEditor)||element.closest('label')?.control;
   if(inputModes.has(editor))release();
  }
  dialog.addEventListener('pointerdown',activate,capture);
  dialog.addEventListener('click',activate,capture);
  dialog.addEventListener('keydown',event=>{if(event.isTrusted&&event.key==='Tab')release();},capture);
  dialog.addEventListener('focusin',event=>{
   if(inputModes.has(event.target))target.focus({preventScroll:true});
  },capture);
  dialog.addEventListener('close',()=>{if(!dialog.open)release();},capture);
  guards.set(dialog,release);
  return editors;
 }

 window.ADirectorModal={
  open(dialog){
   if(dialog.open)return;
   guards.get(dialog)?.();
   const active=document.activeElement;
   if(active?.matches('input,textarea')||active?.isContentEditable)active.blur();
   window.ADirectorSettingsNotices?.prepareDialog(dialog);
   dialog.hidden=false;
   dialog.querySelectorAll('[autofocus]').forEach(node=>node.removeAttribute('autofocus'));
   let target=dialog.querySelector(':scope > .ad-modal-focus');
   if(!target){
    target=document.createElement('span');
    target.className='ad-modal-focus';
    target.tabIndex=-1;
    dialog.prepend(target);
   }
   target.setAttribute('autofocus','');

   const editors=guardEditors(dialog,target);
   // Keep native dialog autofocus from reaching a text field during showModal().
   const fields=editors.filter(editor=>editor.matches('input:enabled,textarea:enabled'));
   for(const field of fields)field.disabled=true;
   try{
    dialog.showModal();
    target.focus({preventScroll:true});
   }catch(error){
    guards.get(dialog)?.();
    throw error;
   }finally{
    for(const field of fields)field.disabled=false;
   }
  }
 };
})();
