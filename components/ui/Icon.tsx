// The one icon set of the app: Lucide (stroke icons on a 24-unit grid).
// Components refer to icons by a semantic name, so the mapping lives in one place.
import {
  AlertTriangle, ArrowDownToLine, ArrowRight, ArrowUpFromLine, Binary, BookOpen, Bookmark, Braces, Bug, CalendarClock, Check,
  ChevronDown, ChevronLeft, ChevronRight, Circle, Clock, Code2, Copy, Cpu, Eraser, Eye, FastForward, FileCode2, Flag, FlaskConical,
  HelpCircle, Info, LayoutDashboard, Layers, Lightbulb, ListChecks, Lock, Maximize2, Menu, MemoryStick, Microscope, Minimize2, Moon,
  Network, PanelBottomClose, PanelBottomOpen, PanelRightClose, PanelRightOpen, Pause, Pencil, Play, Redo2, Repeat, Rewind, RotateCcw,
  Search, Server, Settings, SquareTerminal, Star, StepBack, StepForward, Sun, Target, TerminalSquare, Trash2, WrapText, X,
  Download, Upload, Map as MapIcon, Route, GraduationCap, CircleDot,
  CircuitBoard, Library, Boxes, Hammer, ArrowLeftRight, Plug, Box, PenLine,
  type LucideIcon,
} from 'lucide-react';

const ICONS = {
  menu: Menu, close: X, x: X, search: Search, sun: Sun, moon: Moon, check: Check,
  chevronDown: ChevronDown, chevronRight: ChevronRight, chevronLeft: ChevronLeft, arrowRight: ArrowRight,
  star: Star, bookmark: Bookmark, book: BookOpen, code: Code2, file: FileCode2,
  play: Play, pause: Pause, stepFwd: StepForward, stepBack: StepBack, restart: RotateCcw,
  stepInto: ArrowDownToLine, stepOver: Redo2, stepOut: ArrowUpFromLine, cont: FastForward, back: Rewind,
  edit: Pencil, expand: Maximize2, shrink: Minimize2, cpu: Cpu, memory: MemoryStick, layers: Layers, bug: Bug,
  flask: FlaskConical, quiz: HelpCircle, eye: Eye, bulb: Lightbulb, gear: Settings, clock: Clock, lock: Lock,
  warn: AlertTriangle, info: Info, terminal: SquareTerminal, target: Target, repeat: Repeat, dashboard: LayoutDashboard,
  flag: Flag, copy: Copy, eraser: Eraser, wrap: WrapText, trash: Trash2, schedule: CalendarClock, list: ListChecks,
  microscope: Microscope, circle: Circle, circleDot: CircleDot,
  download: Download, upload: Upload, map: MapIcon, route: Route, goal: GraduationCap,
  panelRightClose: PanelRightClose, panelRightOpen: PanelRightOpen, panelBottomClose: PanelBottomClose, panelBottomOpen: PanelBottomOpen,
  // learning paths
  binary: Binary, braces: Braces, os: TerminalSquare, network: Network, server: Server,
  logic: CircuitBoard, library: Library, boxes: Boxes, hammer: Hammer, swap: ArrowLeftRight, plug: Plug, box: Box, pen: PenLine,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

export default function Icon({ name, size = 16, label, className, fill }: { name: IconName; size?: number; label?: string; className?: string; fill?: boolean }) {
  const C = ICONS[name];
  return <C className={`icon ${className ?? ''}`} size={size} strokeWidth={1.9} fill={fill ? 'currentColor' : 'none'}
    aria-hidden={label ? undefined : true} role={label ? 'img' : undefined} aria-label={label} focusable={false} />;
}
