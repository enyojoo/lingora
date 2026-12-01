import {
  ArrowLeft, ArrowRight, BookOpen, Camera, Check, CircleCheck, CircleHelp, Clock,
  Download, Drama, Eye, EyeOff, Flower2, Gamepad2, Gift, Headphones, Heart, HeartHandshake,
  Hourglass, Inbox, Languages, Layers, Lightbulb, Lock, LogOut, Mail, Map as MapIcon,
  MessageCircle, Moon, NotebookPen, NotebookText, PartyPopper, Pencil, Plus, Puzzle,
  Scale, Search, Send, Settings, Shuffle, SkipForward, Sparkles, Sprout, Star, Sun,
  Target, User, Users, Image as ImageIcon, ChevronDown, GraduationCap, Volume2, Square, Bell, X, Trash2, CalendarDays, Play,
} from "lucide-react";

export const icons = {
  back: ArrowLeft, next: ArrowRight, book: BookOpen, camera: Camera, check: Check,
  done: CircleCheck, help: CircleHelp, clock: Clock, download: Download, drama: Drama,
  eye: Eye, eyeoff: EyeOff, flower: Flower2, play: Gamepad2, gift: Gift, headphones: Headphones,
  heart: Heart, together: HeartHandshake, hourglass: Hourglass, inbox: Inbox,
  languages: Languages, layers: Layers, idea: Lightbulb, lock: Lock, signout: LogOut,
  mail: Mail, map: MapIcon, chat: MessageCircle, moon: Moon, homework: NotebookPen,
  project: NotebookText, party: PartyPopper, edit: Pencil, plus: Plus, puzzle: Puzzle,
  scale: Scale, search: Search, send: Send, settings: Settings, shuffle: Shuffle,
  skip: SkipForward, sparkles: Sparkles, sprout: Sprout, star: Star, sun: Sun,
  chevron: ChevronDown, listen: Volume2, stop: Square, bell: Bell, close: X, trash: Trash2, calendar: CalendarDays, videoplay: Play, teach: GraduationCap, target: Target, user: User, users: Users, image: ImageIcon,
} as const;
export type IconName = keyof typeof icons;

export function Icon({
  name,
  size = 20,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  const Glyph = icons[name];
  return (
    <Glyph
      size={size}
      strokeWidth={2.2}
      aria-hidden="true"
      focusable="false"
      className={className ? "icon " + className : "icon"}
    />
  );
}

/** Solid rounded-square badge with a white vector glyph. */
export function IconBadge({
  name,
  tone = "green",
  size = 22,
}: {
  name: IconName;
  tone?: "green" | "rose" | "gold" | "plum";
  size?: number;
}) {
  return (
    <span className={"badge-ico " + tone} aria-hidden="true">
      <Icon name={name} size={size} />
    </span>
  );
}
