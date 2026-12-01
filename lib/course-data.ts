import "server-only";
import raw from "../data/ru-en.v1.json";
import { curriculum } from "./schema";
export const course = curriculum.parse(raw);
