export const courseSequence = Array.from({length:6},(_,month)=>[
 ...Array.from({length:12},(_,index)=>"ru-en-"+String(month*12+index+1).padStart(3,"0")),
 "review-0"+(month+1)
]).flat();
export const russianSequence=Array.from({length:12},(_,index)=>"en-ru-"+String(index+1).padStart(3,"0"));
/** The unit that follows `id` in its own direction: English-to-Russian lessons use the full 72 lesson sequence with its monthly reviews. */
export function followingUnit(id:string){
 if(id.startsWith("en-ru-")){const at=russianFullSequence.indexOf(id);return at<0?null:russianFullSequence[at+1]??null;}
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

/**
 * The lesson a learner is working on: the one they started and did not finish, else the first not yet done.
 * A monthly review is not a lesson, so it points at the last lesson of that month.
 */
export function currentLessonId(rows: { unit_id: string; completed_at: string | null }[], reversed: boolean): string {
  const prefix = reversed ? "en-ru-" : "ru-en-";
  const sequence = reversed ? russianFullSequence : courseSequence;
  const done = new Set(rows.filter((r) => r.completed_at).map((r) => r.unit_id));
  const started = rows.find((r) => !r.completed_at && r.unit_id.startsWith(prefix))?.unit_id;
  const next = started ?? sequence.find((id) => !done.has(id)) ?? prefix + "072";
  if (next.startsWith(prefix)) return next;
  const month = Number(next.slice(-1));
  return prefix + String(month * 12).padStart(3, "0");
}
