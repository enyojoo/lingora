import {editMaterial} from "../../../guided-actions";
import Link from "next/link";
import {notFound} from "next/navigation";
import {guidedCourse} from "../../../../../lib/guided-course";
import {journeyContext} from "../../../../../lib/db/server";
import {translator,type Mode} from "../../../../../lib/demo";
import {GuidedLesson} from "../../../guided-player";
export default async function Page({params}:{params:Promise<{journey:string;unit:string}>}){
 const {journey,unit}=await params,ctx=await journeyContext(journey);
 if(!ctx)notFound();
 const journeyRow=await ctx.db.from("learning_journeys").select("learner_id").eq("id",journey).single();
 if(journeyRow.error)throw Error("Could not open lesson");
 const learnerId=journeyRow.data.learner_id;
 const [profile,learner,saved,materials]=await Promise.all([ctx.db.from("profiles").select("mode,preferred_minutes,favourite_food,interests").eq("id",ctx.user.id).single(),ctx.db.from("profiles").select("favourite_food,interests").eq("id",learnerId).single(),ctx.db.from("guided_lessons").select("*").eq("journey_id",journey).eq("unit_id",unit).maybeSingle(),ctx.db.from("lesson_materials").select("id,kind,en,ru").match({journey_id:journey,unit_id:unit}).order("id")]);
 if(profile.error||learner.error||saved.error||materials.error)throw Error("Could not open lesson");
 const teacherWords=materials.data.filter(m=>m.kind==="word").map(m=>({en:m.en,ru:m.ru}));
 const course=guidedCourse(unit,{favouriteFood:learner.data.favourite_food??"",teacherWords});
 if(!course)notFound();
 const mode=profile.data.mode as Mode,t=translator(mode);
 const cueUnit=["ru-en-003","ru-en-016","ru-en-017","ru-en-018"].includes(unit);
 return <main className="reader"><Link href="/workspace">← {t("My course","Мой курс")}</Link><h1>{t(...course.lesson.title)}</h1><p>{t(...course.lesson.goal)}</p><GuidedLesson key={journey+unit+ctx.user.id} {...{journey,unit,mode}} teacher={ctx.teacher} preferredMinutes={profile.data.preferred_minutes} personalCue={cueUnit?learner.data.favourite_food:learner.data.interests} materials={materials.data} initial={saved.data} rounds={course.rounds}/>{ctx.teacher&&<details className="panel"><summary>{t("My teaching materials","Мои учебные материалы")}</summary>{[...materials.data,{id:"",kind:"word",en:"",ru:""}].map(m=><form className="settings" key={m.id} action={editMaterial.bind(null,journey,unit)}><input type="hidden" name="id" value={m.id}/><label>{t("Material","Материал")}<select name="kind" defaultValue={m.kind}><option value="word">{t("Vocabulary","Слово")}</option><option value="question">{t("Conversation card","Карточка")}</option><option value="exercise">{t("Exercise","Задание")}</option></select></label><label>English<input required name="en" maxLength={400} defaultValue={m.en}/></label><label>Русский<input required name="ru" maxLength={400} defaultValue={m.ru}/></label><button>{t("Save material","Сохранить материал")}</button>{m.id&&<button formNoValidate name="delete" value="yes">{t("Remove","Удалить")}</button>}</form>)}</details>}
 <Link href={'/workspace/'+journey+'/'+unit}>{ctx.teacher?t("Teaching guide and practice materials","Руководство и материалы"):t("Practice library and private notes","Практика и личные заметки")}</Link></main>;
}
