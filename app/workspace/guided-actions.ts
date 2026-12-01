"use server";
import {revalidatePath} from "next/cache";
import {journeyContext} from "../../lib/db/server";
import {guidedCourse} from "../../lib/guided-course";
import type {LessonState} from "../../lib/guided";
export async function lessonSnapshot(journey:string,unit:string){
 const ctx=await journeyContext(journey);if(!ctx)throw Error("Access denied");
 const {data,error}=await ctx.db.from("guided_lessons").select("*").eq("journey_id",journey).eq("unit_id",unit).maybeSingle();
 if(error)throw Error("Cannot read session");return data as LessonState|null;
}
export async function lessonMove(journey:string,unit:string,revision:number,action:string,minutes:30|45){
 const ctx=await journeyContext(journey),course=guidedCourse(unit);
 if(!ctx||!course)throw Error("Lesson unavailable");
 const {data:s,error}=await ctx.db.from("guided_lessons").select("*").eq("journey_id",journey).eq("unit_id",unit).maybeSingle();
 if(error)throw Error("Cannot read session");
 if((s?.revision??0)!==revision)return {stale:true,state:s as LessonState};
 const rounds=course.rounds.filter(r=>!r.extra||(action==="begin"?minutes:s?.minutes)===45);
 let destination=rounds[0].id;
 if(action==="begin"&&!s?.finished){
 const {data,error}=await ctx.db.from("lesson_progress").select("activity_id,completed_at").eq("journey_id",journey).eq("unit_id",unit).maybeSingle();
 if(error)throw Error("Cannot read progress");
 if(data&&!data.completed_at)destination=rounds.find(r=>r.stage===data.activity_id)?.id??destination;
 }
 if(action==="done"||action==="skipped"){
 const at=rounds.findIndex(r=>r.id===s?.round_id);if(at<0)throw Error("Round unavailable");
 destination=rounds[at+1]?.id??"end";
 }
 const result=await ctx.db.rpc("guided_move",{journey,unit,expected:revision,command:action,destination,duration:minutes});
 if(result.error){if(result.error.message.includes("stale round"))return {stale:true,state:await lessonSnapshot(journey,unit)};throw Error("Could not update lesson");}
 return {stale:false,state:result.data as LessonState};
}

export async function editMaterial(journey:string,unit:string,form:FormData){
 const ctx=await journeyContext(journey);if(!ctx?.teacher)throw Error("Teacher access required");
 const id=String(form.get("id")||"");
 const table=ctx.db.from("lesson_materials");
 const fields={kind:String(form.get("kind")||""),en:String(form.get("en")||"").trim(),ru:String(form.get("ru")||"").trim()};
 const result=form.get("delete")==="yes"?await table.delete().match({id,journey_id:journey,unit_id:unit}):id?await table.update(fields).match({id,journey_id:journey,unit_id:unit}):await table.insert({...fields,journey_id:journey,unit_id:unit});
 if(result.error)throw Error("Could not save teaching material");
 revalidatePath("/workspace/"+journey+"/"+unit+"/guided");
}
