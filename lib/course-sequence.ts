export const courseSequence = Array.from({length:6},(_,month)=>[
 ...Array.from({length:12},(_,index)=>"ru-en-"+String(month*12+index+1).padStart(3,"0")),
 "review-0"+(month+1)
]).flat();
export function followingUnit(id:string){
 const index=courseSequence.indexOf(id);
 return index<0?null:courseSequence[index+1]??null;
}
export function guidedPath(journey:string,unit:string){
 return "/workspace/"+journey+"/"+unit+(unit.startsWith("ru-en-")?"/guided":"");
}
