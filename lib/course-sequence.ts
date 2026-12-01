export const courseSequence = Array.from({length:6},(_,month)=>[
 ...Array.from({length:12},(_,index)=>"ru-en-"+String(month*12+index+1).padStart(3,"0")),
 "review-0"+(month+1)
]).flat();
export const russianSequence=Array.from({length:12},(_,index)=>"en-ru-"+String(index+1).padStart(3,"0"));
export function followingUnit(id:string){
 if(id.startsWith("en-ru-")){const at=russianSequence.indexOf(id);return at<0?null:russianSequence[at+1]??null;}
 const index=courseSequence.indexOf(id);
 return index<0?null:courseSequence[index+1]??null;
}
export function guidedPath(journey:string,unit:string){
 return "/workspace/"+journey+"/"+unit+(unit.startsWith("ru-en-")||unit.startsWith("en-ru-")?"/guided":"");
}

export const russianFullSequence = Array.from({length:6},(_,month)=>[
 ...Array.from({length:12},(_,index)=>"en-ru-"+String(month*12+index+1).padStart(3,"0")),
 "review-0"+(month+1)
]).flat();
/** Next unit in the journey's own direction; reviews are shared ids so the journey decides. */
export function nextUnit(id:string,reversed:boolean){
 const sequence=reversed?russianFullSequence:courseSequence;
 const index=sequence.indexOf(id);
 return index<0?null:sequence[index+1]??null;
}
