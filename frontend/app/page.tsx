/* eslint-disable @next/next/no-img-element */
"use client";

import React, {
  useRef,
  useEffect,
  useState,
  useMemo,
  useCallback,
  memo,
} from "react";
import Image from "next/image";
import { motion, AnimatePresence, Variants } from "framer-motion";
import { createBrowserClient } from "@supabase/ssr";
import {
  Zap,
  Brain,
  Code,
  Sparkles,
  Image as ImageIcon,
  X,
  Flame,
  Download,
  Eye,
  Paperclip,
  Globe,
  Trash2,
  Search,
  StopCircle,
  ChevronDown,
  MessageSquare,
  ExternalLink,
  Terminal as TerminalIcon,
  Braces,
  ThumbsUp,
  ThumbsDown,
  AlertTriangle,
  RotateCcw,
  Plus,
  Copy,
  Check,
  Settings,
  ChevronRight,
  Send,
  Mic,
  MicOff,
  Shield,
  Layers,
  FileText,
  Box,
  SlidersHorizontal,
  Monitor,
  Lock,
  LogOut,
  Menu,
  Pencil,
  PanelRight,
  Bot,
} from "lucide-react";

import {
  useChatStore,
  EngineMode,
  Message,
  UserProfile,
  ChatHistoryItem,
  Attachment,
  PluginMode,
  ImageTier,
} from "../src/store/useChatStore";
import Antigravity from "../src/components/Antigravity";
import HamsterLoader from "../src/components/HamsterLoader";

// ============================================================================
// CONSTANTS & TYPES
// ============================================================================
const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8000";
const MAX_FILE_SIZE_MB = 8;
const STREAM_RENDER_INTERVAL_MS = 50;

type ExportFormat = "markdown" | "json";

interface AstraLimits {
  tokens_left: number;
  tier: string;
  h5_used: number;
  d1_used: number;
  d7_used: number;
}

// ============================================================================
// DESIGN TOKENS — Obsidian & Gold Astra OS Palette
// ============================================================================
const styleSheet = `
.astra-root * { box-sizing: border-box; }
.astra-root {
  --void: #08080b;
  --panel: #0e0d12;
  --card: #15141a;
  --card-hi: #1c1a22;
  --gold: #d9b06a;
  --gold-soft: #f0d9a8;
  --gold-line: rgba(217, 176, 106, 0.28);
  --gold-glow: rgba(217, 176, 106, 0.18);
  --teal: #5eead4;
  --violet: #a78bfa;
  --danger: #f87171;
  --ink: #f4f2ec;
  --ink-dim: #9c99a3;
  --ink-faint: #676470;
  --hairline: rgba(255, 255, 255, 0.08);

  --bg-primary: var(--void);
  --bg-secondary: var(--panel);
  --bg-tertiary: var(--card);
  --bg-card: var(--card-hi);
  --surface-elevated: var(--card-hi);
  --border: var(--hairline);
  --border-hover: var(--gold-line);
  --text-primary: var(--ink);
  --text-secondary: var(--ink-dim);
  --text-muted: var(--ink-faint);

  font-family: var(--font-sans), "Inter", sans-serif;
  background: var(--void);
  color: var(--ink);
}
.astra-serif { font-family: var(--font-display), "Playfair Display", serif; }
.astra-label {
  font-size: 11px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--ink-dim);
  font-weight: 600;
}
@keyframes astra-pulse { 0%, 100% { opacity: 0.55; } 50% { opacity: 1; } }
.astra-pulse { animation: astra-pulse 2.2s ease-in-out infinite; }
.astra-hover:hover { background: rgba(255,255,255,0.04); }
.astra-card-hover { transition: transform 0.2s ease, border-color 0.2s ease, background 0.2s ease; }
.astra-card-hover:hover { transform: translateY(-2px); border-color: var(--gold-line); background: var(--card-hi); }
.astra-scroll::-webkit-scrollbar { width: 6px; }
.astra-scroll::-webkit-scrollbar-thumb { background: var(--hairline); border-radius: 10px; }
.astra-input::placeholder { color: var(--ink-faint); }
.astra-focus:focus-visible { outline: 1px solid var(--gold); outline-offset: 2px; }
.prose-astra { color: var(--ink); }
.astra-hint { display: none; }
@media (min-width: 640px) { .astra-hint { display: inline-block !important; } }
`;

// ============================================================================
// ENGINE CONFIG — All 5 Flagship Modes
// ============================================================================
interface EngineSpec {
  id: EngineMode;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string; style?: React.CSSProperties }>;
  color: string;
  desc: string;
}

const ENGINES: EngineSpec[] = [
  { id: "flash", label: "Flash", icon: Zap, color: "#F59E0B", desc: "Fast responses & instant tools" },
  { id: "thinking", label: "Think", icon: Brain, color: "#10B981", desc: "Extended chain-of-thought" },
  { id: "cowork", label: "Canvas", icon: Code, color: "#5EEAD4", desc: "Dual-engine live HTML/React sandbox" },
  { id: "apex", label: "Agent", icon: Bot, color: "#A78BFA", desc: "19-tool ReAct autonomous swarm" },
  { id: "vision", label: "Vision", icon: ImageIcon, color: "#60A5FA", desc: "Image generation & analysis" },
];

const PLUGIN_TO_ENGINE: Record<Exclude<PluginMode, null>, EngineMode> = {
  agent: "apex",
  code: "cowork",
  image: "vision",
  deepseek: "thinking",
};

// ============================================================================
// ANIMATION VARIANTS
// ============================================================================
const fadeUp: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.25, ease: "easeOut" } },
};

// ============================================================================
// UTILITIES
// ============================================================================
function detectBestEngine(text: string): EngineMode | null {
  const t = text.toLowerCase();
  if (/```/.test(text)) return "cowork";
  if (
    /\b(draw|paint|generate|create|make|design)\b[^.!?\n]{0,25}\b(image|picture|photo|illustration|artwork|logo|icon|drawing|painting)\b/.test(
      t
    )
  ) {
    return "vision";
  }
  if (
    /\b(write|build|create|make|generate)\b[^.!?\n]{0,30}\b(web app|website|webpage|web page|dashboard|landing page|html|calculator app|timer app)\b/.test(
      t
    )
  ) {
    return "cowork";
  }
  if (/\b(explain|why|how does|walk me through|reason through|think through|step by step|compare)\b/.test(t)) {
    return "thinking";
  }
  return null;
}

function exportChat(messages: Message[], format: ExportFormat = "markdown") {
  let content = "";
  if (format === "markdown") {
    content = `# Astra AI — Chat Export\n\n> Exported ${new Date().toLocaleString()}\n\n---\n\n`;
    messages.forEach((m) => {
      content += `### ${m.role === "user" ? "You" : "Astra"}\n\n${m.content || ""}\n\n---\n\n`;
    });
  } else {
    content = JSON.stringify(messages, null, 2);
  }
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `astra-chat-${Date.now()}.${format === "json" ? "json" : "md"}`;
  a.click();
  URL.revokeObjectURL(url);
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function inlineParse(text: string): string {
  const safe = escapeHtml(text);
  return safe
    .replace(/\*\*(.*?)\*\*/g, '<strong class="text-[var(--ink)] font-semibold">$1</strong>')
    .replace(/\*(.*?)\*/g, '<em class="text-[var(--ink-dim)]">$1</em>')
    .replace(
      /`([^`]+)`/g,
      '<code class="bg-[var(--card)] text-[var(--teal)] px-1.5 py-0.5 rounded text-[0.85em] font-mono border border-[var(--hairline)]">$1</code>'
    )
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer" class="text-[var(--gold-soft)] underline hover:text-[var(--gold)] transition-colors">$1</a>'
    );
}

function extractHtmlDocument(code: string): string {
  if (!code) return "";
  const htmlMatch = code.match(/```html\s*\n?([\s\S]*?)(?:```|$)/i);
  if (htmlMatch?.[1]) {
    const inner = htmlMatch[1].trim();
    if (inner.startsWith("```html")) {
      return inner.replace(/^```html\s*\n?/i, "").replace(/```\s*$/, "");
    }
    return inner;
  }
  const genericMatch = code.match(/```(?:jsx|tsx|js|javascript|css)?\s*\n?([\s\S]*?)```/i);
  if (genericMatch?.[1]) return genericMatch[1];
  if (code.includes("<html") || code.includes("<!DOCTYPE") || code.includes("<body")) {
    return code.replace(/```\w*\n?/g, "").replace(/```/g, "");
  }
  return code;
}

// ============================================================================
// UI PRIMITIVES
// ============================================================================
function SectionLabel({
  icon: Icon,
  children,
}: {
  icon?: React.ComponentType<{ size?: number; style?: React.CSSProperties }>;
  children: React.ReactNode;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
      {Icon && <Icon size={13} style={{ color: "var(--gold)" }} />}
      <span className="astra-label">{children}</span>
    </div>
  );
}

function NavItem({
  icon: Icon,
  label,
  active,
  onClick,
}: {
  icon: React.ComponentType<{ size?: number; className?: string; style?: React.CSSProperties }>;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`astra-hover astra-focus flex items-center justify-center md:justify-start gap-2 md:gap-[10px] p-[16px_12px] md:p-[12px_16px] rounded-xl md:rounded-[14px] transition-all ${
        active ? "bg-[rgba(94,234,212,0.15)] text-[var(--teal)]" : "bg-transparent text-[var(--ink)]"
      }`}
      style={{ border: "none", cursor: "pointer", whiteSpace: "nowrap", flex: "1 1 auto", minWidth: 0 }}
    >
      <Icon size={18} style={{ opacity: active ? 1 : 0.6, flexShrink: 0 }} />
      <span
        className="hidden md:inline text-left"
        style={{ fontWeight: 600, fontSize: 13.5, letterSpacing: "0.01em", overflow: "hidden", textOverflow: "ellipsis" }}
      >
        {label}
      </span>
    </button>
  );
}

function ToggleSwitch({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return (
    <button
      onClick={onToggle}
      aria-pressed={on}
      className="astra-focus"
      style={{
        width: 44,
        height: 25,
        borderRadius: 999,
        border: "1px solid " + (on ? "var(--gold-line)" : "var(--hairline)"),
        background: on ? "rgba(217,176,106,0.25)" : "rgba(255,255,255,0.04)",
        position: "relative",
        cursor: "pointer",
        flexShrink: 0,
      }}
    >
      <span
        style={{
          position: "absolute",
          top: 2,
          left: on ? 21 : 2,
          width: 19,
          height: 19,
          borderRadius: "50%",
          background: on ? "linear-gradient(135deg, var(--gold-soft), var(--gold))" : "#5a5860",
          transition: "left 0.2s ease",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 10,
          color: "#1a1a1a",
        }}
      >
        {on ? "✓" : ""}
      </span>
    </button>
  );
}

// ============================================================================
// COPY & DOWNLOAD WIDGETS
// ============================================================================
const CopyButton = memo(({ text }: { text: string }) => {
  const [copied, setCopied] = useState(false);
  const handle = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button
      onClick={handle}
      className={`flex items-center gap-1 rounded-md transition-all px-2 py-1 text-xs font-medium ${
        copied ? "text-[#4ade80]" : "text-[var(--ink-dim)] hover:text-[var(--ink)] hover:bg-white/10"
      }`}
    >
      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
});
CopyButton.displayName = "CopyButton";

const DownloadWidget = memo(({ content, filename }: { content: string; filename: string }) => {
  const isHtml = filename.endsWith(".html");
  const isPy = filename.endsWith(".py");
  const isJs = filename.endsWith(".js") || filename.endsWith(".ts") || filename.endsWith(".tsx");

  const iconBg = isHtml ? "bg-orange-500/20" : isPy ? "bg-blue-500/20" : isJs ? "bg-yellow-500/20" : "bg-zinc-500/20";
  const iconColor = isHtml
    ? "text-orange-400"
    : isPy
    ? "text-blue-400"
    : isJs
    ? "text-yellow-400"
    : "text-zinc-400";
  const ext = filename.split(".").pop()?.toUpperCase() || "FILE";

  return (
    <div className="flex items-center justify-between w-60 px-3 py-2 rounded-xl border border-[rgba(255,255,255,0.06)] bg-[rgba(255,255,255,0.02)] hover:bg-[rgba(255,255,255,0.04)] transition-all">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${iconBg}`}>
          <FileText className={`w-4 h-4 ${iconColor}`} />
        </div>
        <div className="flex flex-col min-w-0">
          <span className="text-[12px] font-medium text-gray-200 truncate">{filename}</span>
          <span className="text-[10px] text-gray-500 font-mono">{ext} File</span>
        </div>
      </div>
      <button
        onClick={() => {
          const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = filename;
          a.click();
          URL.revokeObjectURL(url);
        }}
        className="p-1.5 rounded-full hover:bg-[rgba(255,255,255,0.1)] text-gray-400 hover:text-white transition-all"
        title="Download File"
      >
        <Download className="w-4 h-4" />
      </button>
    </div>
  );
});
DownloadWidget.displayName = "DownloadWidget";

// ============================================================================
// MARKDOWN RENDERER
// ============================================================================
const MarkdownContent = memo(
  ({ text, onOpenCanvas }: { text: string; onOpenCanvas?: (code: string) => void }) => {
    if (!text) return null;

    const blocks = text.split(/(```[\s\S]*?(?:```|$))/g);
    return (
      <div className="prose-astra">
        {blocks.map((block, i) => {
          if (block.startsWith("```")) {
            const match = block.match(/```([\w#+-]*)\n?([\s\S]*?)(?:```|$)/);
            const lang = match?.[1] || "text";
            const code = match?.[2] || block.replace(/```[\w#+-]*\n?/g, "").replace(/```/g, "");
            const isRenderable = ["html", "htm", "svg"].includes(lang.toLowerCase()) || /<!doctype|<html/i.test(code);
            const extMap: Record<string, string> = {
              python: "py",
              py: "py",
              javascript: "js",
              js: "js",
              typescript: "ts",
              ts: "ts",
              react: "tsx",
              tsx: "tsx",
              jsx: "jsx",
              html: "html",
              css: "css",
              json: "json",
              bash: "sh",
              sh: "sh",
            };
            const fileExt = extMap[lang.toLowerCase()] || "txt";

            return (
              <div
                key={i}
                style={{
                  margin: "16px 0",
                  borderRadius: "12px",
                  border: "1px solid rgba(255,255,255,0.08)",
                  background: "#0D0D11",
                  overflow: "hidden",
                  boxShadow: "0 20px 40px rgba(0,0,0,0.4)",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "10px 16px",
                    background: "#1C1C22",
                    borderBottom: "1px solid rgba(255,255,255,0.04)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                    <div style={{ display: "flex", gap: "7px" }}>
                      <div style={{ width: 11, height: 11, borderRadius: "50%", background: "#FF5F56" }} />
                      <div style={{ width: 11, height: 11, borderRadius: "50%", background: "#FFBD2E" }} />
                      <div style={{ width: 11, height: 11, borderRadius: "50%", background: "#27C93F" }} />
                    </div>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 600,
                        color: "#999",
                        letterSpacing: "0.06em",
                        textTransform: "uppercase",
                      }}
                    >
                      {lang || "CODE"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <CopyButton text={code} />
                    {isRenderable && onOpenCanvas && (
                      <button
                        onClick={() => onOpenCanvas(block)}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-[var(--teal)] hover:bg-teal-500/10 transition-all"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Preview in Canvas
                      </button>
                    )}
                  </div>
                </div>
                <pre className="p-4 overflow-x-auto text-[13px] font-mono leading-relaxed text-[#CDD6F4] m-0 max-h-[420px]">
                  <code>{code}</code>
                </pre>
                <div className="px-3 py-2 border-t border-[var(--hairline)] bg-[var(--panel)] flex justify-end">
                  <DownloadWidget content={code} filename={`astra_${lang || "snippet"}.${fileExt}`} />
                </div>
              </div>
            );
          }

          const lines = block.split("\n");
          const elems: React.ReactNode[] = [];
          let listBuf: string[] = [];
          let listType: "ul" | "ol" | null = null;

          const flushList = (key: string) => {
            if (!listBuf.length) return;
            const Tag = listType === "ol" ? "ol" : "ul";
            elems.push(
              <Tag
                key={key}
                className={`my-3 pl-5 space-y-1 ${listType === "ol" ? "list-decimal" : "list-disc"} text-[var(--ink)]`}
              >
                {listBuf.map((l, li) => (
                  <li
                    key={li}
                    className="text-[15px] leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: inlineParse(l) }}
                  />
                ))}
              </Tag>
            );
            listBuf = [];
            listType = null;
          };

          lines.forEach((line, li) => {
            const t = line.trim();
            if (/^[-*=_.\s]{4,}$/.test(t)) {
              flushList(`l${li}`);
              if (t === "---" || t === "***" || t === "___") {
                elems.push(<hr key={li} className="border-t border-[var(--hairline)] my-4 opacity-40" />);
              }
              return;
            }
            if (t.startsWith("### ")) {
              flushList(`l${li}`);
              elems.push(
                <h3
                  key={li}
                  className="text-base font-bold text-[var(--ink)] mt-5 mb-2"
                  dangerouslySetInnerHTML={{ __html: inlineParse(t.slice(4)) }}
                />
              );
              return;
            }
            if (t.startsWith("## ")) {
              flushList(`l${li}`);
              elems.push(
                <h2
                  key={li}
                  className="text-lg font-bold text-[var(--ink)] mt-7 mb-3 border-b border-[var(--hairline)] pb-2"
                  dangerouslySetInnerHTML={{ __html: inlineParse(t.slice(3)) }}
                />
              );
              return;
            }
            if (t.startsWith("# ")) {
              flushList(`l${li}`);
              elems.push(
                <h1
                  key={li}
                  className="text-xl font-bold text-[var(--ink)] mt-7 mb-3"
                  dangerouslySetInnerHTML={{ __html: inlineParse(t.slice(2)) }}
                />
              );
              return;
            }
            if (t.startsWith("> ")) {
              flushList(`l${li}`);
              elems.push(
                <blockquote
                  key={li}
                  className="border-l-4 border-[var(--hairline)] pl-4 my-3 text-[var(--ink-dim)] italic text-[15px]"
                  dangerouslySetInnerHTML={{ __html: inlineParse(t.slice(2)) }}
                />
              );
              return;
            }
            if (t.startsWith("- ") || t.startsWith("* ")) {
              if (listType !== "ul") {
                flushList(`l${li}`);
                listType = "ul";
              }
              listBuf.push(t.slice(2));
              return;
            }
            if (/^\d+\. /.test(t)) {
              if (listType !== "ol") {
                flushList(`l${li}`);
                listType = "ol";
              }
              listBuf.push(t.replace(/^\d+\. /, ""));
              return;
            }
            flushList(`l${li}`);
            if (t) {
              elems.push(
                <p
                  key={li}
                  className="text-[15px] leading-[1.8] text-[var(--ink)] my-2"
                  dangerouslySetInnerHTML={{ __html: inlineParse(line) }}
                />
              );
            }
          });
          flushList(`end${i}`);
          return <div key={i}>{elems}</div>;
        })}
      </div>
    );
  }
);
MarkdownContent.displayName = "MarkdownContent";

// ============================================================================
// THINKING BLOCK
// ============================================================================
const ThinkingBlock = memo(({ thought, isStreaming }: { thought: string; isStreaming: boolean }) => {
  const [open, setOpen] = useState(isStreaming);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [finalSec, setFinalSec] = useState<number | null>(null);
  const startRef = useRef<number | null>(null);
  const wasStreamingRef = useRef(isStreaming);

  useEffect(() => {
    if (!isStreaming) return;
    if (startRef.current === null) startRef.current = Date.now();
    const id = setInterval(() => {
      if (startRef.current) setElapsed(Math.round((Date.now() - startRef.current) / 1000));
    }, 250);
    return () => clearInterval(id);
  }, [isStreaming]);

  useEffect(() => {
    if (wasStreamingRef.current && !isStreaming) {
      const duration = startRef.current !== null ? Math.max(1, Math.round((Date.now() - startRef.current) / 1000)) : null;
      queueMicrotask(() => {
        if (duration !== null) {
          setFinalSec(duration);
          setElapsed(duration);
        }
        setOpen(false);
      });
    }
    wasStreamingRef.current = isStreaming;
  }, [isStreaming]);

  const label = isStreaming
    ? elapsed && elapsed > 0
      ? `Thinking… ${elapsed}s`
      : "Thinking…"
    : finalSec
    ? `Thought for ${finalSec}s`
    : "Reasoning trace";

  return (
    <div className="mb-4 rounded-xl border border-[rgba(167,139,250,0.2)] bg-[var(--panel)] overflow-hidden">
      <button
        onClick={() => setOpen((p) => !p)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-white/5 transition-colors"
      >
        <div
          className={`w-6 h-6 rounded-lg bg-[rgba(167,139,250,0.15)] flex items-center justify-center border border-[rgba(167,139,250,0.3)] ${
            isStreaming ? "shadow-[0_0_10px_rgba(167,139,250,0.4)]" : ""
          }`}
        >
          <Brain className={`w-3.5 h-3.5 text-[var(--violet)] ${isStreaming ? "animate-pulse" : ""}`} />
        </div>
        <span className="text-xs font-semibold text-[var(--violet)] uppercase tracking-widest flex-1">{label}</span>
        <ChevronDown
          className={`w-4 h-4 text-[rgba(167,139,250,0.5)] transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="px-4 pb-4 border-t border-[rgba(167,139,250,0.1)] pt-3">
          <div className="text-[12px] font-mono text-[rgba(167,139,250,0.8)] whitespace-pre-wrap leading-relaxed border-l-2 border-[rgba(167,139,250,0.25)] pl-4 max-h-[340px] overflow-y-auto astra-scroll">
            {thought}
          </div>
        </div>
      )}
    </div>
  );
});
ThinkingBlock.displayName = "ThinkingBlock";

// ============================================================================
// AGENT TERMINAL
// ============================================================================
const AgentTerminal = memo(({ steps, isActive }: { steps: string[]; isActive: boolean }) => {
  if (!steps?.length) return null;
  return (
    <div
      style={{
        margin: "14px 0",
        borderRadius: "12px",
        border: "1px solid rgba(255,255,255,0.08)",
        background: "#0D0D11",
        overflow: "hidden",
        boxShadow: "0 20px 40px rgba(0,0,0,0.4)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          padding: "9px 14px",
          background: "#1C1C22",
          borderBottom: "1px solid rgba(255,255,255,0.04)",
        }}
      >
        <div style={{ display: "flex", gap: "7px" }}>
          <div style={{ width: 11, height: 11, borderRadius: "50%", background: "#FF5F56" }} />
          <div style={{ width: 11, height: 11, borderRadius: "50%", background: "#FFBD2E" }} />
          <div style={{ width: 11, height: 11, borderRadius: "50%", background: "#27C93F" }} />
        </div>
        <div
          style={{
            flex: 1,
            textAlign: "center",
            fontSize: "11px",
            fontWeight: 600,
            color: "#8d8b93",
            letterSpacing: "0.05em",
          }}
        >
          agent-protocol — {isActive ? "running" : "completed"}
        </div>
        <div style={{ width: 40 }} />
      </div>
      <div
        className="astra-scroll"
        style={{
          padding: "14px",
          maxHeight: "260px",
          overflowY: "auto",
          fontFamily: "var(--font-mono), monospace",
          fontSize: "12px",
          color: "#A0A0B0",
          lineHeight: 1.7,
        }}
      >
        {steps.map((step, idx) => {
          const isCur = isActive && idx === steps.length - 1;
          const s = step.toLowerCase();
          const color = s.includes("error")
            ? "#FF5F56"
            : s.includes("achieved") || s.includes("done")
            ? "#27C93F"
            : s.includes("search") || s.includes("executing tool") || s.includes("observation")
            ? "#38BDF8"
            : "#B4B4C2";
          return (
            <motion.div
              key={idx}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: isCur ? 1 : 0.78, x: 0 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              style={{ display: "flex", gap: "14px", marginBottom: "4px" }}
            >
              <span style={{ color: "#444", userSelect: "none" }}>{(idx + 1).toString().padStart(2, "0")}</span>
              <span style={{ color }}>{step}</span>
            </motion.div>
          );
        })}
        {isActive && (
          <div style={{ display: "flex", gap: "14px", marginTop: "4px" }}>
            <span style={{ color: "#444" }}>{(steps.length + 1).toString().padStart(2, "0")}</span>
            <span style={{ color: "#888" }} className="animate-pulse">
              _
            </span>
          </div>
        )}
      </div>
    </div>
  );
});
AgentTerminal.displayName = "AgentTerminal";

// ============================================================================
// IMAGE TILE
// ============================================================================
const ImageTile = memo(({ url }: { url: string }) => {
  const isErr =
    !url ||
    url.includes("error") ||
    (!url.startsWith("data:image") && !url.startsWith("http") && !url.startsWith("blob:"));
  if (isErr) {
    return (
      <div className="mt-4 rounded-xl border border-red-500/20 bg-red-950/20 p-4 text-red-400 text-sm flex items-center gap-3">
        <AlertTriangle className="w-5 h-5 shrink-0" /> Vision engine error: {url || "No payload received."}
      </div>
    );
  }
  return (
    <div className="mt-4 rounded-xl overflow-hidden border border-[var(--hairline)] max-w-lg group relative">
      <img
        src={url}
        alt="Generated by Astra Vision"
        className="w-full h-auto object-cover group-hover:scale-[1.02] transition-transform duration-700"
        onError={(e) => {
          (e.target as HTMLImageElement).style.display = "none";
        }}
      />
      <div className="absolute bottom-0 inset-x-0 p-3 bg-gradient-to-t from-black/80 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex justify-end">
        <button
          onClick={() => {
            const a = document.createElement("a");
            a.href = url;
            a.download = `astra-${Date.now()}.jpg`;
            a.click();
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-[var(--gold)] text-[#1a1408] rounded-lg text-xs font-bold hover:bg-[var(--gold-soft)] transition-all"
        >
          <Download className="w-3.5 h-3.5" /> Save
        </button>
      </div>
    </div>
  );
});
ImageTile.displayName = "ImageTile";

// ============================================================================
// CANVAS PANEL
// ============================================================================
const CanvasPanel = memo(
  ({ code, isStreaming, onClose }: { code: string; isStreaming: boolean; onClose: () => void }) => {
    const [manualTab, setManualTab] = useState<"preview" | "source" | null>(null);
    const [refresh, setRefresh] = useState(0);
    const tab = isStreaming ? "source" : manualTab ?? "preview";
    const setTab = (next: "preview" | "source") => setManualTab(next);

    const doc = useMemo(() => extractHtmlDocument(code), [code]);

    const handleDownloadHtml = () => {
      const blob = new Blob([doc], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `astra-canvas-${Date.now()}.html`;
      a.click();
      URL.revokeObjectURL(url);
    };

    return (
      <motion.div
        initial={{ x: "100%", opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: "100%", opacity: 0 }}
        transition={{ type: "spring", damping: 28, stiffness: 220 }}
        className="w-full md:w-[48vw] lg:w-[45vw] xl:w-[42vw] min-w-[320px] shrink-0 h-full flex flex-col border-l border-[rgba(255,255,255,0.08)] bg-[#0A0A0F] z-50 shadow-2xl relative overflow-hidden pointer-events-auto"
      >
        <div
          className="absolute inset-0 pointer-events-none z-0"
          style={{ background: "radial-gradient(circle at top right, rgba(94,234,212,0.05), transparent 60%)" }}
        />

        <div className="h-16 flex items-center justify-between gap-2 px-4 border-b border-[rgba(255,255,255,0.08)] shrink-0 bg-[rgba(10,10,15,0.9)] backdrop-blur-xl z-10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[rgba(94,234,212,0.15)] to-[rgba(59,130,246,0.15)] flex items-center justify-center border border-[rgba(94,234,212,0.2)] shrink-0">
              <TerminalIcon className="w-4 h-4 text-[var(--teal)]" />
            </div>
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-[var(--ink)] tracking-wide flex items-center gap-2 truncate">
                Astra Canvas
                {isStreaming && (
                  <span className="flex h-2 w-2 relative shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--teal)] opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--teal)]" />
                  </span>
                )}
              </div>
              <div className="text-[10px] text-[var(--teal)] font-mono uppercase tracking-widest opacity-80 truncate">
                {isStreaming ? "Synthesizing..." : "Live Sandbox"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center bg-[rgba(0,0,0,0.4)] rounded-xl p-1 border border-[rgba(255,255,255,0.08)] shrink-0">
              {(["preview", "source"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold uppercase tracking-wider transition-all whitespace-nowrap flex items-center gap-1.5 ${
                    tab === t
                      ? "bg-[rgba(94,234,212,0.18)] text-[var(--teal)] border border-[rgba(94,234,212,0.3)]"
                      : "text-[var(--ink-faint)] hover:text-[var(--ink)] border border-transparent"
                  }`}
                >
                  {t === "preview" ? (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      Preview
                    </>
                  ) : (
                    <>
                      <Braces className="w-3.5 h-3.5" />
                      Source
                    </>
                  )}
                </button>
              ))}
            </div>
            <button
              onClick={() => setRefresh((r) => r + 1)}
              title="Refresh Preview"
              className="p-2 text-[var(--ink-dim)] hover:text-[var(--teal)] hover:bg-[rgba(94,234,212,0.1)] rounded-xl transition-all shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              onClick={handleDownloadHtml}
              title="Download HTML"
              className="p-2 text-[var(--ink-dim)] hover:text-[var(--gold)] hover:bg-white/5 rounded-xl transition-all shrink-0"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              title="Close Canvas"
              className="p-2 bg-red-500/15 text-red-400 hover:bg-red-500/30 hover:text-white rounded-xl transition-all border border-red-500/25 shrink-0 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-hidden z-10 m-3 rounded-xl border border-[rgba(255,255,255,0.08)] bg-white shadow-2xl relative">
          {tab === "preview" ? (
            isStreaming ? (
              <div className="flex flex-col items-center justify-center w-full h-full bg-[#0D0D12] rounded-xl text-[var(--teal)] font-mono text-sm gap-4">
                <div className="animate-spin w-8 h-8 border-2 border-[var(--teal)] border-t-transparent rounded-full" />
                Building Sandbox...
              </div>
            ) : (
              <iframe
                key={refresh}
                srcDoc={doc}
                className="w-full h-full border-none bg-white rounded-xl"
                sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
                title="Astra Canvas Live Preview"
              />
            )
          ) : (
            <div className="h-full overflow-auto p-5 bg-[#0D0D12] rounded-xl astra-scroll">
              <div className="flex justify-end mb-3">
                <CopyButton text={doc} />
              </div>
              <pre className="text-[13px] font-mono text-[#A6ACCD] whitespace-pre-wrap break-words leading-relaxed selection:bg-[rgba(94,234,212,0.3)]">
                <code>{doc}</code>
              </pre>
            </div>
          )}
        </div>
      </motion.div>
    );
  }
);
CanvasPanel.displayName = "CanvasPanel";

// ============================================================================
// DRAG DROP OVERLAY
// ============================================================================
const DragDropOverlay = memo(({ active }: { active: boolean }) => (
  <AnimatePresence>
    {active && (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[200] flex items-center justify-center"
      >
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
        <motion.div
          initial={{ scale: 0.9 }}
          animate={{ scale: 1 }}
          exit={{ scale: 0.95 }}
          className="relative z-10 flex flex-col items-center gap-4 w-96 h-56 rounded-2xl border-2 border-dashed border-[rgba(94,234,212,0.5)] bg-[rgba(94,234,212,0.05)] backdrop-blur-xl"
        >
          <motion.div
            animate={{ y: [-4, 4, -4] }}
            transition={{ repeat: Infinity, duration: 1.5 }}
            className="mt-12"
          >
            <Paperclip className="w-12 h-12 text-[var(--teal)]" strokeWidth={1.5} />
          </motion.div>
          <p className="text-[var(--ink)] font-bold text-lg">Drop files here</p>
          <p className="text-[var(--ink-dim)] text-sm">Images, PDFs, DOCX, code</p>
        </motion.div>
      </motion.div>
    )}
  </AnimatePresence>
));
DragDropOverlay.displayName = "DragDropOverlay";

// ============================================================================
// MESSAGE BLOCK
// ============================================================================
const MessageBlock = memo(
  ({
    msg,
    isLast,
    isStreaming,
    onOpenCanvas,
    onRegenerate,
    onPin,
    onRate,
    activeEngine,
  }: {
    msg: Message;
    isLast: boolean;
    isStreaming: boolean;
    onOpenCanvas?: (c: string) => void;
    onRegenerate?: () => void;
    onPin?: (id: string) => void;
    onRate?: (id: string, r: "up" | "down") => void;
    activeEngine?: EngineMode;
  }) => {
    const isUser = msg.role === "user";
    const [hover, setHover] = useState(false);
    const [copied, setCopied] = useState(false);

    const copyMsg = () => {
      navigator.clipboard.writeText(msg.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    };

    const isGreetingInThought =
      !msg.content &&
      msg.thought &&
      /^\s*(hey there|hello[!.]?|hi there|what's on your mind)/i.test(msg.thought);
    const effectiveThought = isGreetingInThought ? null : msg.thought;
    const rawContent = msg.content || (isGreetingInThought ? msg.thought || "" : "");

    return (
      <motion.div
        variants={fadeUp}
        initial="hidden"
        animate="visible"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        className={`group w-full flex ${isUser ? "justify-end" : "justify-start"} mb-6`}
      >
        {!isUser && (
          <div className="shrink-0 w-8 h-8 rounded-full flex items-center justify-center mr-4 mt-0.5 overflow-hidden border border-[var(--hairline)] bg-[var(--panel)]">
            <Image src="/ASTRA_LOGO.png" alt="Astra AI" width={32} height={32} className="w-full h-full object-cover" />
          </div>
        )}

        <div className={`flex flex-col ${isUser ? "items-end max-w-[80%]" : "items-start flex-1 min-w-0"}`}>
          {msg.attachments && msg.attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-2">
              {msg.attachments.map((att, i) => (
                <div
                  key={i}
                  className="flex items-center gap-2 bg-[var(--card)] border border-[var(--hairline)] rounded-lg px-3 py-2"
                >
                  {att.type?.startsWith("image/") ? (
                    <img src={att.data || att.url} alt={att.name} className="w-6 h-6 rounded object-cover" />
                  ) : (
                    <FileText className="w-4 h-4 text-[var(--ink-dim)]" />
                  )}
                  <span className="text-[12px] text-[var(--ink-dim)] truncate max-w-[140px]">{att.name}</span>
                </div>
              ))}
            </div>
          )}

          <div
            className={`relative ${isUser ? "" : "w-full"}`}
            style={
              isUser
                ? {
                    background: "rgba(255,255,255,0.04)",
                    border: "1px solid rgba(255,255,255,0.08)",
                    borderRadius: "20px",
                    padding: "12px 18px",
                    color: "#EFECE6",
                    fontSize: "15px",
                    fontWeight: 400,
                    lineHeight: 1.6,
                  }
                : {
                    color: "#F3F4F6",
                    fontSize: "15.5px",
                    lineHeight: 1.75,
                    fontWeight: 300,
                  }
            }
          >
            {!isUser && (
              <div className="w-full min-w-0">
                {effectiveThought && <ThinkingBlock thought={effectiveThought} isStreaming={isStreaming && isLast} />}
                {msg.agentSteps && msg.agentSteps.length > 0 && (
                  <AgentTerminal steps={msg.agentSteps} isActive={isStreaming && isLast && !msg.content} />
                )}
                {msg.imagePayload && <ImageTile url={msg.imagePayload} />}
                {rawContent && <MarkdownContent text={rawContent} onOpenCanvas={onOpenCanvas} />}
                {!rawContent && isStreaming && isLast && (
                  <div className="flex items-center gap-2 py-1 px-1">
                    {activeEngine !== "flash" && <Sparkles className="w-4 h-4 text-[var(--gold)] animate-pulse" />}
                    <span className="text-[var(--gold)] text-[13px] tracking-wider animate-pulse font-mono uppercase font-semibold">
                      {activeEngine === "flash"
                        ? "Generating..."
                        : activeEngine === "apex"
                        ? "Executing tools..."
                        : activeEngine === "cowork"
                        ? "Architecting..."
                        : "Thinking..."}
                    </span>
                  </div>
                )}
                {msg.metrics?.tokensUsed !== undefined && !isStreaming && (
                  <div className="mt-3 text-[11px] text-[var(--ink-faint)] flex items-center gap-3 font-mono">
                    {msg.engine && <span className="uppercase text-[var(--gold)]/70">{msg.engine}</span>}
                    {msg.engine && <span>·</span>}
                    <span>{msg.metrics.tokensUsed} tokens</span>
                    {msg.metrics.latencyMs ? (
                      <>
                        <span>·</span>
                        <span>{(msg.metrics.latencyMs / 1000).toFixed(1)}s</span>
                      </>
                    ) : null}
                  </div>
                )}
              </div>
            )}

            {isUser && <div className="whitespace-pre-wrap">{msg.content}</div>}
          </div>

          {!isUser && !isStreaming && (
            <div
              className={`flex items-center gap-1 mt-2 opacity-0 group-hover:opacity-100 transition-opacity ${
                hover ? "opacity-100" : ""
              }`}
            >
              {onRegenerate && (
                <button
                  onClick={onRegenerate}
                  className="p-1.5 text-[var(--ink-dim)] hover:text-[var(--gold)] hover:bg-[var(--card-hi)] rounded-md transition-colors"
                  title="Regenerate"
                >
                  <RotateCcw size={14} />
                </button>
              )}
              <button
                onClick={copyMsg}
                className="p-1.5 text-[var(--ink-dim)] hover:text-[var(--gold)] hover:bg-[var(--card-hi)] rounded-md transition-colors"
                title="Copy text"
              >
                {copied ? <Check size={14} className="text-[#4ade80]" /> : <Copy size={14} />}
              </button>
              {onPin && (
                <button
                  onClick={() => onPin(msg.id)}
                  className={`p-1.5 rounded-md transition-colors ${
                    msg.pinned
                      ? "text-[var(--gold)] bg-[var(--gold)]/10"
                      : "text-[var(--ink-dim)] hover:text-[var(--gold)] hover:bg-[var(--card-hi)]"
                  }`}
                  title="Pin message"
                >
                  <Flame size={14} />
                </button>
              )}
              {onRate && (
                <>
                  <div className="w-[1px] h-3 bg-[var(--hairline)] mx-1" />
                  <button
                    onClick={() => onRate(msg.id, "up")}
                    className={`p-1.5 rounded-md transition-colors ${
                      msg.rating === "up"
                        ? "text-[var(--teal)]"
                        : "text-[var(--ink-dim)] hover:text-[var(--teal)] hover:bg-[var(--card-hi)]"
                    }`}
                  >
                    <ThumbsUp size={14} />
                  </button>
                  <button
                    onClick={() => onRate(msg.id, "down")}
                    className={`p-1.5 rounded-md transition-colors ${
                      msg.rating === "down"
                        ? "text-[var(--danger)]"
                        : "text-[var(--ink-dim)] hover:text-[var(--danger)] hover:bg-[var(--card-hi)]"
                    }`}
                  >
                    <ThumbsDown size={14} />
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </motion.div>
    );
  }
);
MessageBlock.displayName = "MessageBlock";

// ============================================================================
// LIVE STREAM BLOCK
// ============================================================================
const LiveStreamBlock = memo(
  ({
    rawContent,
    rawThought,
    steps,
    activeEngine,
    onOpenCanvas,
  }: {
    rawContent: string;
    rawThought: string;
    steps: string[];
    activeEngine?: EngineMode;
    onOpenCanvas?: (c: string) => void;
  }) => {
    const isGreetingInThought =
      !rawContent &&
      rawThought &&
      /^\s*(hey there|hello[!.]?|hi there|what's on your mind)/i.test(rawThought);
    const thought = isGreetingInThought ? "" : rawThought;
    const content = rawContent || (isGreetingInThought ? rawThought : "");

    return (
      <motion.div variants={fadeUp} initial="hidden" animate="visible" className="w-full flex justify-start mb-6">
        <div className="shrink-0 w-8 h-8 rounded-full flex items-center justify-center mr-4 mt-0.5 overflow-hidden border border-[var(--hairline)] bg-[var(--panel)]">
          <Image src="/ASTRA_LOGO.png" alt="Astra AI" width={32} height={32} className="w-full h-full object-cover" />
        </div>
        <div className="flex-1 min-w-0">
          {thought && <ThinkingBlock thought={thought} isStreaming />}
          {steps?.length > 0 && <AgentTerminal steps={steps} isActive />}
          {content ? (
            <MarkdownContent text={content} onOpenCanvas={onOpenCanvas} />
          ) : (
            !steps?.length && (
              <div className="flex items-center gap-2 py-1 px-1">
                {activeEngine !== "flash" && <Sparkles className="w-4 h-4 text-[var(--gold)] animate-pulse" />}
                <span className="text-[var(--gold)] text-[13px] tracking-wider animate-pulse font-mono uppercase font-semibold">
                  {activeEngine === "flash"
                    ? "Generating..."
                    : activeEngine === "apex"
                    ? "Initializing ReAct swarm..."
                    : activeEngine === "cowork"
                    ? "Architecting dual-engine Canvas..."
                    : "Thinking..."}
                </span>
              </div>
            )
          )}
        </div>
      </motion.div>
    );
  }
);
LiveStreamBlock.displayName = "LiveStreamBlock";

// ============================================================================
// SIDEBAR
// ============================================================================
const Sidebar = memo(
  ({
    chatHistory,
    currentChatId,
    onLoadChat,
    onRenameChat,
    onDeleteChat,
    onNewChat,
    onExport,
    hasMessages,
    user,
    limits,
    onSettings,
    onCloseMobile,
  }: {
    chatHistory: ChatHistoryItem[];
    currentChatId: string | null;
    onLoadChat: (id: string) => void;
    onRenameChat: (id: string, title: string) => void;
    onDeleteChat: (id: string) => void;
    onNewChat: () => void;
    onExport: () => void;
    hasMessages: boolean;
    user: UserProfile;
    limits: AstraLimits | null;
    onSettings: () => void;
    onCloseMobile?: () => void;
  }) => {
    const [search, setSearch] = useState("");
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editTitle, setEditTitle] = useState("");

    const filtered = chatHistory.filter((c) => !search || c.title?.toLowerCase().includes(search.toLowerCase()));

    const isUnlimited =
      user?.email === "mk074377@gmail.com" || limits?.tier === "infinite";

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const week = new Date(today);
    week.setDate(week.getDate() - 7);

    const groups: { label: string; items: ChatHistoryItem[] }[] = [];
    const todayItems = filtered.filter((c) => new Date(c.created_at) >= today);
    const yesterdayItems = filtered.filter((c) => {
      const d = new Date(c.created_at);
      return d >= yesterday && d < today;
    });
    const weekItems = filtered.filter((c) => {
      const d = new Date(c.created_at);
      return d >= week && d < yesterday;
    });
    const olderItems = filtered.filter((c) => new Date(c.created_at) < week);
    if (todayItems.length) groups.push({ label: "Today", items: todayItems });
    if (yesterdayItems.length) groups.push({ label: "Yesterday", items: yesterdayItems });
    if (weekItems.length) groups.push({ label: "Last 7 days", items: weekItems });
    if (olderItems.length) groups.push({ label: "Older", items: olderItems });

    const commitRename = (id: string) => {
      const trimmed = editTitle.trim();
      if (trimmed) onRenameChat(id, trimmed);
      setEditingId(null);
    };

    return (
      <div
        style={{
          width: 268,
          padding: "14px 16px",
          borderRight: "1px solid var(--hairline)",
          display: "flex",
          flexDirection: "column",
          background: "var(--void)",
          height: "100%",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 18,
            padding: "0 4px",
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Image
              src="/ASTRA_LOGO.png"
              alt="Astra AI"
              width={36}
              height={36}
              style={{ objectFit: "contain", filter: "drop-shadow(0 0 8px rgba(201,169,110,0.45))" }}
            />
            <div>
              <div style={{ fontWeight: 700, fontSize: 15, color: "var(--ink)" }}>Astra AI</div>
              <div style={{ fontSize: 10.5, color: "var(--ink-faint)" }}>
                by{" "}
                <a
                  href="https://evolnex.digital"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[var(--ink)] transition-colors"
                  style={{ textDecoration: "none", color: "inherit" }}
                >
                  Evolnex Digital
                </a>
              </div>
            </div>
          </div>
          {onCloseMobile && (
            <button
              onClick={onCloseMobile}
              className="md:hidden p-1.5 rounded-lg text-[var(--ink-dim)] hover:text-[var(--ink)] hover:bg-white/5"
              aria-label="Close sidebar"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <button
          onClick={onNewChat}
          className="astra-hover astra-focus"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 12px",
            borderRadius: 12,
            border: "1px solid var(--gold-line)",
            background: "rgba(217,176,106,0.08)",
            color: "var(--gold-soft)",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
            marginBottom: 10,
            flexShrink: 0,
          }}
        >
          <Plus size={15} /> New conversation
        </button>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            background: "var(--panel)",
            border: "1px solid var(--hairline)",
            borderRadius: 10,
            padding: "8px 10px",
            marginBottom: 16,
            flexShrink: 0,
          }}
        >
          <Search size={13} style={{ color: "var(--ink-faint)", flexShrink: 0 }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search conversations…"
            className="astra-input"
            style={{
              background: "transparent",
              border: "none",
              outline: "none",
              color: "var(--ink-dim)",
              fontSize: 13,
              flex: 1,
              minWidth: 0,
            }}
          />
        </div>

        <div className="astra-scroll" style={{ flex: 1, overflowY: "auto", minHeight: 0 }}>
          {groups.length === 0 && (
            <p
              style={{
                fontSize: 12,
                color: "var(--ink-faint)",
                textAlign: "center",
                marginTop: 32,
                fontStyle: "italic",
              }}
            >
              No conversations yet
            </p>
          )}
          {groups.map((group) => (
            <div key={group.label} style={{ marginBottom: 16 }}>
              <div className="astra-label" style={{ padding: "6px 6px", fontSize: 10 }}>
                {group.label}
              </div>
              {group.items.map((chat) => (
                <div
                  key={chat.id}
                  className="group astra-hover"
                  style={{ position: "relative", borderRadius: 10, display: "flex", alignItems: "center" }}
                >
                  {editingId === chat.id ? (
                    <input
                      autoFocus
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onBlur={() => commitRename(chat.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") commitRename(chat.id);
                        if (e.key === "Escape") setEditingId(null);
                      }}
                      className="w-full px-2.5 py-2 text-[13px] bg-[var(--card)] text-[var(--ink)] rounded-lg border border-[var(--gold-line)] outline-none"
                    />
                  ) : (
                    <>
                      <button
                        onClick={() => onLoadChat(chat.id)}
                        style={{
                          width: "100%",
                          textAlign: "left",
                          padding: "9px 52px 9px 10px",
                          borderRadius: 10,
                          fontSize: 13,
                          border: "none",
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          background: currentChatId === chat.id ? "var(--card)" : "transparent",
                          color: currentChatId === chat.id ? "var(--ink)" : "var(--ink-dim)",
                        }}
                      >
                        <MessageSquare
                          size={13}
                          style={{ color: currentChatId === chat.id ? "var(--gold)" : "var(--ink-faint)", flexShrink: 0 }}
                        />
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {chat.title || "Untitled"}
                        </span>
                      </button>
                      <div className="absolute right-1.5 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingId(chat.id);
                            setEditTitle(chat.title || "");
                          }}
                          title="Rename chat"
                          className="p-1.5 rounded-md text-[var(--ink-faint)] hover:text-[var(--gold)] hover:bg-white/5"
                        >
                          <Pencil size={12} />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteChat(chat.id);
                          }}
                          title="Delete chat"
                          className="p-1.5 rounded-md text-[var(--ink-faint)] hover:text-red-400 hover:bg-red-500/10"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>

        <div
          style={{
            paddingTop: 12,
            borderTop: "1px solid var(--hairline)",
            display: "flex",
            flexDirection: "column",
            gap: 10,
            flexShrink: 0,
          }}
        >
          {hasMessages && (
            <button
              onClick={onExport}
              className="astra-hover astra-focus flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-[var(--hairline)] text-[12px] font-medium text-[var(--ink-dim)] hover:text-[var(--ink)]"
            >
              <Download size={13} /> Export Markdown
            </button>
          )}

          {isUnlimited ? (
            <div className="px-2.5 py-2 rounded-xl border border-[var(--gold-line)] bg-[rgba(217,176,106,0.06)] flex items-center justify-between text-[11px]">
              <span className="text-[var(--gold-soft)] font-semibold uppercase tracking-wider">Titan Tier</span>
              <span className="font-mono text-[var(--teal)]">Unlimited</span>
            </div>
          ) : (
            <div style={{ padding: "0 2px", display: "flex", flexDirection: "column", gap: "8px" }}>
              <div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    fontSize: 10,
                    color: "var(--ink-faint)",
                    marginBottom: 4,
                  }}
                >
                  <span>5-Hour Window</span>
                  <span style={{ fontFamily: "monospace" }}>
                    {Math.max(0, 2000 - (limits?.h5_used || 0)).toLocaleString()} left
                  </span>
                </div>
                <div style={{ height: 3, background: "var(--hairline)", borderRadius: 999, overflow: "hidden" }}>
                  <div
                    style={{
                      height: "100%",
                      background: "linear-gradient(90deg, #00FFFF, #3B82F6)",
                      borderRadius: 999,
                      width: `${Math.min(100, (Math.max(0, 2000 - (limits?.h5_used || 0)) / 2000) * 100)}%`,
                      transition: "width 0.3s ease",
                    }}
                  />
                </div>
              </div>
              <div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    fontSize: 10,
                    color: "var(--ink-faint)",
                    marginBottom: 4,
                  }}
                >
                  <span>Daily Total</span>
                  <span style={{ fontFamily: "monospace" }}>
                    {Math.max(0, 5000 - (limits?.d1_used || 0)).toLocaleString()} left
                  </span>
                </div>
                <div style={{ height: 3, background: "var(--hairline)", borderRadius: 999, overflow: "hidden" }}>
                  <div
                    style={{
                      height: "100%",
                      background: "linear-gradient(90deg, #8A2BE2, #EC4899)",
                      borderRadius: 999,
                      width: `${Math.min(100, (Math.max(0, 5000 - (limits?.d1_used || 0)) / 5000) * 100)}%`,
                      transition: "width 0.3s ease",
                    }}
                  />
                </div>
              </div>
              <div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    fontSize: 10,
                    color: "var(--ink-faint)",
                    marginBottom: 4,
                  }}
                >
                  <span>7-Day Total</span>
                  <span style={{ fontFamily: "monospace" }}>
                    {Math.max(0, 30000 - (limits?.d7_used || 0)).toLocaleString()} left
                  </span>
                </div>
                <div style={{ height: 3, background: "var(--hairline)", borderRadius: 999, overflow: "hidden" }}>
                  <div
                    style={{
                      height: "100%",
                      background: "linear-gradient(90deg, #F59E0B, #EF4444)",
                      borderRadius: 999,
                      width: `${Math.min(100, (Math.max(0, 30000 - (limits?.d7_used || 0)) / 30000) * 100)}%`,
                      transition: "width 0.3s ease",
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          <button
            onClick={onSettings}
            className="astra-hover astra-focus"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "8px",
              borderRadius: 12,
              border: "1px solid transparent",
              background: "transparent",
              cursor: "pointer",
              textAlign: "left",
            }}
          >
            <div
              style={{
                width: 30,
                height: 30,
                borderRadius: "50%",
                background: "var(--card-hi)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 13,
                fontWeight: 600,
                color: "var(--ink)",
                flexShrink: 0,
              }}
            >
              {user?.name?.charAt(0)?.toUpperCase() || "U"}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: "var(--ink)",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {user?.name || "User"}
              </div>
              <div
                style={{
                  fontSize: 10.5,
                  color: "var(--ink-faint)",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {user?.email}
              </div>
            </div>
            <Settings size={14} style={{ color: "var(--ink-faint)", flexShrink: 0 }} />
          </button>
        </div>
      </div>
    );
  }
);
Sidebar.displayName = "Sidebar";

// ============================================================================
// WELCOME SCREEN
// ============================================================================
const WelcomeScreen = memo(
  ({
    user,
    onStarter,
  }: {
    user: UserProfile;
    onStarter: (prompt: string, engine: EngineMode, webSearch?: boolean) => void;
  }) => {
    const starters: { label: string; sub: string; icon: EngineSpec["icon"]; engine: EngineMode; web?: boolean; prompt: string }[] = [
      {
        label: "Autonomous Agent",
        sub: "ReAct swarm + 19 live tools",
        icon: Bot,
        engine: "apex",
        prompt: "Check top Hacker News stories and current Bitcoin price, then summarize key themes.",
      },
      {
        label: "Live Code Canvas",
        sub: "Dual-engine React/HTML sandbox",
        icon: Code,
        engine: "cowork",
        prompt: "Build an interactive dark-mode Pomodoro focus timer web app with session stats.",
      },
      {
        label: "Deep Think",
        sub: "Step-by-step analytical trace",
        icon: Brain,
        engine: "thinking",
        prompt: "Compare circuit-breaker FSMs vs simple retries in distributed AI routers step by step.",
      },
      {
        label: "Live Web & Tools",
        sub: "Real-time weather, FX & search",
        icon: Globe,
        engine: "flash",
        web: true,
        prompt: "What is the current weather in Tokyo and convert 100 USD to INR?",
      },
    ];

    const hour = new Date().getHours();
    const greeting = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";

    return (
      <motion.div
        variants={fadeUp}
        initial="hidden"
        animate="visible"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          minHeight: "100%",
          textAlign: "center",
          padding: 24,
          maxWidth: 680,
          margin: "0 auto",
        }}
      >
        <div
          style={{
            width: 88,
            height: 88,
            borderRadius: "50%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "radial-gradient(circle, rgba(201,169,110,0.22), transparent 70%)",
            boxShadow: "0 0 40px rgba(201,169,110,0.22)",
          }}
        >
          <Image src="/ASTRA_LOGO.png" alt="Astra AI" width={58} height={58} style={{ objectFit: "contain" }} priority />
        </div>
        <div
          className="astra-serif"
          style={{ fontSize: 32, fontWeight: 600, marginBottom: 8, marginTop: 14, color: "var(--ink)" }}
        >
          Good {greeting}, {user?.name?.split(" ")[0] || "there"}.
        </div>
        <p style={{ color: "var(--ink-dim)", fontSize: 14, marginBottom: 28 }}>
          Choose an engine below or ask Astra anything.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
          {starters.map(({ label, sub, icon: Icon, engine, web, prompt }) => (
            <button
              key={label}
              onClick={() => onStarter(prompt, engine, web)}
              className="astra-card-hover astra-focus"
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: 14,
                borderRadius: 16,
                border: "1px solid var(--hairline)",
                background: "var(--card)",
                textAlign: "left",
                cursor: "pointer",
              }}
            >
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  background: "var(--card-hi)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <Icon size={16} style={{ color: "var(--gold)" }} />
              </div>
              <div className="min-w-0 flex-1">
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{label}</div>
                <div style={{ fontSize: 11, color: "var(--ink-faint)", marginTop: 2 }}>{sub}</div>
              </div>
              <ChevronRight size={14} style={{ color: "var(--ink-faint)", flexShrink: 0 }} />
            </button>
          ))}
        </div>
      </motion.div>
    );
  }
);
WelcomeScreen.displayName = "WelcomeScreen";

// ============================================================================
// INPUT DOCK
// ============================================================================
interface InputDockProps {
  input: string;
  setInput: React.Dispatch<React.SetStateAction<string>>;
  isStreaming: boolean;
  isUncensored: boolean;
  setIsUncensored: React.Dispatch<React.SetStateAction<boolean>>;
  webSearchActive: boolean;
  setWebSearchActive: (active: boolean) => void;
  attachments: Attachment[];
  setAttachments: React.Dispatch<React.SetStateAction<Attachment[]>>;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onSubmit: () => void;
  onAbort: () => void;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  activeEngine: EngineMode;
  setActiveEngine: (engine: EngineMode) => void;
  isRecording: boolean;
  toggleRecording: () => void;
  onFileError: (msg: string) => void;
}

const InputDock = memo(
  ({
    input,
    setInput,
    isStreaming,
    isUncensored,
    setIsUncensored,
    webSearchActive,
    setWebSearchActive,
    attachments,
    setAttachments,
    fileInputRef,
    onSubmit,
    onAbort,
    inputRef,
    activeEngine,
    setActiveEngine,
    isRecording,
    toggleRecording,
    onFileError,
  }: InputDockProps) => {
    const handleKey = (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey) {
        e.preventDefault();
        if (!isStreaming && (input.trim() || attachments.length > 0)) onSubmit();
      }
    };

    const handlePaste = (e: React.ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const newFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith("image/")) {
          const file = items[i].getAsFile();
          if (file) newFiles.push(file);
        }
      }

      if (newFiles.length > 0) {
        e.preventDefault();
        const currentImgCount = attachments.filter((a) => a.type.startsWith("image/")).length;
        if (newFiles.length + currentImgCount > 5) {
          onFileError("You can attach up to 5 images per message.");
          return;
        }
        newFiles.forEach((f) => {
          const reader = new FileReader();
          reader.onload = (ev) => {
            if (ev.target?.result) {
              setAttachments((prev) => [
                ...prev,
                {
                  id: `att_${Date.now()}_${Math.random()}`,
                  name: f.name || "pasted-image.png",
                  type: f.type,
                  data: ev.target!.result as string,
                  url: ev.target!.result as string,
                },
              ]);
            }
          };
          reader.readAsDataURL(f);
        });
      }
    };

    const autoResize = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setInput(e.target.value);
      e.target.style.height = "auto";
      e.target.style.height = `${Math.min(e.target.scrollHeight, 200)}px`;
    };

    const canSend = !isStreaming && (Boolean(input.trim()) || attachments.length > 0);
    const activeSpec = ENGINES.find((e) => e.id === activeEngine) || ENGINES[0];

    return (
      <div style={{ padding: "0 16px 18px", maxWidth: 820, margin: "0 auto", width: "100%" }}>
        {/* Engine pills — all 5 flagship modes */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
          <div
            style={{
              display: "flex",
              background: "var(--panel)",
              borderRadius: 11,
              padding: 4,
              border: "1px solid var(--hairline)",
              gap: 3,
              flexWrap: "wrap",
            }}
          >
            {ENGINES.map((eng) => {
              const selected = activeEngine === eng.id && !isUncensored;
              return (
                <button
                  key={eng.id}
                  onClick={() => {
                    if (!isUncensored) setActiveEngine(eng.id);
                  }}
                  title={eng.desc}
                  className="astra-focus"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "6px 11px",
                    borderRadius: 8,
                    fontSize: 11,
                    fontWeight: 600,
                    letterSpacing: "0.03em",
                    textTransform: "uppercase",
                    border: selected ? `1px solid ${eng.color}55` : "1px solid transparent",
                    cursor: isUncensored ? "not-allowed" : "pointer",
                    opacity: isUncensored ? 0.4 : 1,
                    background: selected ? "var(--card-hi)" : "transparent",
                    color: selected ? "var(--ink)" : "var(--ink-faint)",
                  }}
                  disabled={isUncensored}
                >
                  <eng.icon size={12} style={{ color: selected ? eng.color : "inherit" }} />
                  {eng.label}
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {isUncensored ? (
              <span
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "5px 11px",
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 600,
                  textTransform: "uppercase",
                  color: "var(--danger)",
                  border: "1px solid rgba(248,113,113,0.3)",
                  background: "rgba(248,113,113,0.1)",
                }}
              >
                <Shield size={12} /> Uncensored
              </span>
            ) : (
              <span className="astra-hint" style={{ fontSize: 11, color: "var(--ink-faint)" }}>
                {activeSpec.desc}
              </span>
            )}
          </div>
        </div>

        {/* Attachments */}
        {attachments.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
            {attachments.map((att, i) => (
              <div
                key={att.id || i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  background: "var(--card)",
                  border: "1px solid var(--hairline)",
                  borderRadius: 10,
                  padding: "6px 10px",
                }}
              >
                {att.type?.startsWith("image/") ? (
                  <img src={att.data || att.url} alt="" style={{ width: 20, height: 20, borderRadius: 6, objectFit: "cover" }} />
                ) : (
                  <FileText size={15} style={{ color: "var(--ink-faint)" }} />
                )}
                <span
                  style={{
                    fontSize: 12,
                    color: "var(--ink-dim)",
                    maxWidth: 120,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {att.name}
                </span>
                <button
                  onClick={() => setAttachments((p) => p.filter((_, j) => j !== i))}
                  style={{ color: "var(--ink-faint)", background: "none", border: "none", cursor: "pointer", display: "flex" }}
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Main input box */}
        <div style={{ borderRadius: 20, border: "1px solid var(--gold-line)", background: "var(--panel)", overflow: "hidden" }}>
          <textarea
            ref={inputRef}
            value={input}
            onChange={autoResize}
            onKeyDown={handleKey}
            onPaste={handlePaste}
            placeholder={
              isUncensored
                ? "Uncensored mode active…"
                : isStreaming
                ? activeEngine === "flash"
                  ? "Generating…"
                  : "Working…"
                : `Message Astra (${activeSpec.label})...`
            }
            disabled={isStreaming}
            rows={1}
            className="astra-input"
            style={{
              width: "100%",
              background: "transparent",
              color: "var(--ink)",
              resize: "none",
              outline: "none",
              border: "none",
              padding: "14px 16px 8px",
              fontSize: 14,
              lineHeight: 1.6,
              maxHeight: 200,
            }}
          />

          <div style={{ display: "flex", alignItems: "center", gap: 4, padding: "4px 10px 10px" }}>
            <input
              type="file"
              multiple
              ref={fileInputRef}
              style={{ display: "none" }}
              accept="image/*,text/*,.pdf,.doc,.docx,.py,.ts,.tsx,.js,.json,.md,.csv"
              onChange={(e) => {
                if (!e.target.files) return;
                const files = Array.from(e.target.files);
                const newImgCount = files.filter((f) => f.type.startsWith("image/")).length;
                const currentImgCount = attachments.filter((a) => a.type.startsWith("image/")).length;
                if (newImgCount + currentImgCount > 5) {
                  onFileError("You can attach up to 5 images per message.");
                  e.target.value = "";
                  return;
                }
                files.forEach((f) => {
                  if (f.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
                    onFileError(`"${f.name}" exceeds ${MAX_FILE_SIZE_MB}MB.`);
                    return;
                  }
                  const reader = new FileReader();
                  reader.onload = (ev) => {
                    if (ev.target?.result) {
                      setAttachments((p) => [
                        ...p,
                        {
                          id: `att_${Date.now()}_${Math.random()}`,
                          name: f.name,
                          type: f.type,
                          data: ev.target!.result as string,
                          url: ev.target!.result as string,
                        },
                      ]);
                    }
                  };
                  reader.readAsDataURL(f);
                });
                e.target.value = "";
              }}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              title="Attach image, PDF, DOCX, or code"
              className="astra-focus"
              style={{ padding: 8, borderRadius: 10, border: "none", background: "none", color: "var(--ink-dim)", display: "flex" }}
            >
              <Paperclip className="w-4 h-4" />
            </button>
            <button
              onClick={() => setWebSearchActive(!webSearchActive)}
              title="Force live web search"
              className="astra-focus"
              style={{
                padding: "6px 10px",
                borderRadius: 10,
                border: webSearchActive ? "1px solid rgba(94,234,212,0.3)" : "1px solid transparent",
                background: webSearchActive ? "rgba(94,234,212,0.12)" : "none",
                color: webSearchActive ? "var(--teal)" : "var(--ink-dim)",
                display: "flex",
                alignItems: "center",
                gap: 5,
                fontSize: 11,
                fontWeight: 600,
              }}
            >
              <Globe className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{webSearchActive ? "Web On" : "Web"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsUncensored((p) => !p);
                if (!isUncensored) setActiveEngine("flash");
              }}
              title="Uncensored research mode"
              className="astra-focus"
              style={{
                padding: 8,
                borderRadius: 10,
                border: "none",
                background: isUncensored ? "rgba(248,113,113,0.12)" : "none",
                color: isUncensored ? "var(--danger)" : "var(--ink-dim)",
                display: "flex",
              }}
            >
              <Shield className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={toggleRecording}
              title="Voice input"
              className="astra-focus"
              style={{
                padding: 8,
                borderRadius: 10,
                border: "none",
                background: isRecording ? "rgba(248,113,113,0.15)" : "none",
                color: isRecording ? "var(--danger)" : "var(--ink-dim)",
                display: "flex",
              }}
            >
              {isRecording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 10 }}>
              <span className="astra-hint" style={{ fontSize: 10.5, color: "var(--ink-faint)", fontFamily: "monospace" }}>
                ↵ Send · ⇧↵ newline
              </span>

              {isStreaming ? (
                <button
                  onClick={onAbort}
                  title="Stop generation"
                  className="astra-focus"
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    background: "rgba(248,113,113,0.15)",
                    border: "1px solid rgba(248,113,113,0.3)",
                    color: "var(--danger)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <StopCircle className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={onSubmit}
                  disabled={!canSend}
                  title="Send message"
                  className="astra-focus"
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    background: canSend ? "linear-gradient(135deg, var(--gold-soft), var(--gold))" : "var(--card-hi)",
                    opacity: canSend ? 1 : 0.4,
                    border: "none",
                    color: "#1a1408",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Send className="w-4 h-4 ml-0.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        <p style={{ textAlign: "center", fontSize: 10.5, color: "var(--ink-faint)", marginTop: 8, letterSpacing: "0.03em" }}>
          Astra AI ·{" "}
          <a
            href="https://evolnex.digital"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[var(--ink)] transition-colors"
            style={{ textDecoration: "none", color: "inherit" }}
          >
            Evolnex Digital
          </a>
          <span style={{ margin: "0 6px", opacity: 0.4 }}>·</span>
          <span>Astra is AI and can make mistakes</span>
        </p>
      </div>
    );
  }
);
InputDock.displayName = "InputDock";

// ============================================================================
// LANDING PAGE
// ============================================================================
const LandingPage = memo(
  ({
    onLogin,
    onManualLogin,
    authError,
    authNotice,
  }: {
    onLogin: () => void;
    onManualLogin: (email: string, pass: string, mode: string, name?: string) => void;
    authError: string;
    authNotice: string;
  }) => {
    const [mode, setMode] = useState<"signin" | "signup">("signin");
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [localError, setLocalError] = useState("");

    const handleSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      setLocalError("");
      if (mode === "signup" && password !== confirmPassword) {
        setLocalError("Passwords do not match.");
        return;
      }
      onManualLogin(email, password, mode, name);
    };

    const inputStyle: React.CSSProperties = {
      width: "100%",
      background: "rgba(255,255,255,0.04)",
      border: "1px solid rgba(255,255,255,0.09)",
      borderRadius: "12px",
      padding: "11px 14px",
      color: "white",
      fontSize: "14px",
      outline: "none",
    };
    const labelStyle: React.CSSProperties = {
      fontSize: "10px",
      fontWeight: "bold",
      color: "#999",
      marginBottom: "6px",
      paddingLeft: "4px",
      textTransform: "uppercase",
      letterSpacing: "0.1em",
    };
    const btnStyle: React.CSSProperties = {
      width: "100%",
      marginTop: "6px",
      padding: "13px",
      background: "linear-gradient(135deg, #E8CA8C, #C9A96E)",
      color: "#0D0C12",
      borderRadius: "12px",
      fontWeight: "bold",
      fontSize: "13.5px",
      textTransform: "uppercase",
      letterSpacing: "0.06em",
      border: "none",
      cursor: "pointer",
      boxShadow: "0 4px 24px rgba(201,169,110,0.32)",
    };

    const displayedError = localError || authError;

    return (
      <div
        style={{
          minHeight: "100dvh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#08080A",
          padding: "24px",
          position: "relative",
          overflow: "hidden",
          width: "100%",
        }}
      >
        <div style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 0 }}>
          <div style={{ width: "100%", height: "100%", position: "absolute" }}>
            <Antigravity
              count={260}
              magnetRadius={6}
              ringRadius={7}
              waveSpeed={0.4}
              waveAmplitude={1}
              particleSize={1.4}
              lerpSpeed={0.05}
              color="#C9A96E"
              autoAnimate
              particleVariance={1}
            />
          </div>
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: "radial-gradient(circle at center, rgba(8,8,11,0.35) 0%, rgba(8,8,11,0.82) 100%)",
            }}
          />
        </div>

        <div
          style={{
            position: "relative",
            zIndex: 10,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            maxWidth: "388px",
            width: "100%",
            padding: "26px 28px",
            background: "rgba(15,15,20,0.86)",
            backdropFilter: "blur(24px)",
            border: "1px solid rgba(201,169,110,0.24)",
            borderRadius: "24px",
            boxShadow: "0 0 80px rgba(201,169,110,0.14)",
          }}
        >
          <div
            style={{
              width: "52px",
              height: "52px",
              borderRadius: "14px",
              background: "linear-gradient(to bottom right, rgba(201,169,110,0.2), rgba(0,0,0,0.4))",
              border: "1px solid rgba(201,169,110,0.3)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: "14px",
              boxShadow: "0 0 50px rgba(201,169,110,0.2)",
            }}
          >
            <img
              src="/ASTRA_LOGO.png"
              alt="Astra AI Logo"
              style={{ width: "36px", height: "36px", objectFit: "contain" }}
            />
          </div>

          <div style={{ marginBottom: "16px" }}>
            <h1 style={{ fontSize: "28px", fontWeight: "bold", color: "white", marginBottom: "6px", letterSpacing: "-0.02em" }}>
              Astra <span style={{ color: "#C9A96E", fontWeight: "300" }}>AI</span>
            </h1>
            <p style={{ color: "#9c99a3", fontSize: "13px", lineHeight: 1.5 }}>
              Agent Swarm · Live Canvas · Deep Think · Vision
            </p>
          </div>

          {displayedError && (
            <div
              style={{
                width: "100%",
                marginBottom: "14px",
                padding: "10px 12px",
                borderRadius: "10px",
                background: "rgba(248,113,113,0.12)",
                border: "1px solid rgba(248,113,113,0.3)",
                color: "#fca5a5",
                fontSize: "12.5px",
                textAlign: "left",
              }}
            >
              {displayedError}
            </div>
          )}

          {authNotice && (
            <div
              style={{
                width: "100%",
                marginBottom: "14px",
                padding: "10px 12px",
                borderRadius: "10px",
                background: "rgba(94,234,212,0.12)",
                border: "1px solid rgba(94,234,212,0.3)",
                color: "#5eead4",
                fontSize: "12.5px",
                textAlign: "left",
              }}
            >
              {authNotice}
            </div>
          )}

          <form
            style={{ width: "100%", display: "flex", flexDirection: "column", gap: "14px", marginBottom: "18px" }}
            onSubmit={handleSubmit}
          >
            {mode === "signup" && (
              <div style={{ display: "flex", flexDirection: "column", textAlign: "left" }}>
                <label style={labelStyle}>Name</label>
                <input value={name} onChange={(e) => setName(e.target.value)} type="text" placeholder="Enter your name" style={inputStyle} required />
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", textAlign: "left" }}>
              <label style={labelStyle}>Email Address</label>
              <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="name@company.com" style={inputStyle} required />
            </div>
            <div style={{ display: "flex", flexDirection: "column", textAlign: "left" }}>
              <label style={labelStyle}>Password</label>
              <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" placeholder="••••••••" style={inputStyle} required />
            </div>
            {mode === "signup" && (
              <div style={{ display: "flex", flexDirection: "column", textAlign: "left" }}>
                <label style={labelStyle}>Confirm Password</label>
                <input value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} type="password" placeholder="••••••••" style={inputStyle} required />
              </div>
            )}
            <button type="submit" style={btnStyle}>
              {mode === "signin" ? "Sign In" : "Create Account"}
            </button>
          </form>

          <div style={{ fontSize: "12px", color: "#9c99a3", marginBottom: "18px" }}>
            {mode === "signin" ? (
              <>
                New to Astra?{" "}
                <button
                  type="button"
                  style={{ color: "#C9A96E", fontWeight: "bold", background: "none", border: "none", cursor: "pointer" }}
                  onClick={() => {
                    setMode("signup");
                    setLocalError("");
                  }}
                >
                  Register Here
                </button>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  style={{ color: "#C9A96E", fontWeight: "bold", background: "none", border: "none", cursor: "pointer" }}
                  onClick={() => {
                    setMode("signin");
                    setLocalError("");
                  }}
                >
                  Sign In
                </button>
              </>
            )}
          </div>

          <div style={{ width: "100%", display: "flex", alignItems: "center", marginBottom: "16px" }}>
            <div style={{ flex: 1, height: "1px", background: "rgba(255,255,255,0.08)" }} />
            <span
              style={{
                padding: "0 14px",
                fontSize: "10px",
                color: "#777",
                textTransform: "uppercase",
                letterSpacing: "0.1em",
                fontWeight: "bold",
              }}
            >
              Encrypted Auth
            </span>
            <div style={{ flex: 1, height: "1px", background: "rgba(255,255,255,0.08)" }} />
          </div>

          <button
            onClick={onLogin}
            type="button"
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "10px",
              padding: "12px 20px",
              background: "rgba(255,255,255,0.07)",
              color: "#ECECEC",
              borderRadius: "12px",
              fontWeight: "600",
              fontSize: "14px",
              border: "1px solid rgba(255,255,255,0.12)",
              cursor: "pointer",
            }}
          >
            <svg style={{ width: "18px", height: "18px" }} viewBox="0 0 24 24">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
            </svg>
            Connect via Google
          </button>
        </div>

        {/* High-contrast backdrop pill so golden particles never wash out footer text */}
        <div
          style={{
            position: "relative",
            marginTop: "20px",
            padding: "8px 18px",
            borderRadius: "999px",
            background: "rgba(8,8,11,0.78)",
            border: "1px solid rgba(255,255,255,0.06)",
            backdropFilter: "blur(8px)",
            fontSize: "10px",
            color: "#9c99a3",
            letterSpacing: "0.18em",
            textTransform: "uppercase",
            fontWeight: "600",
            textAlign: "center",
            zIndex: 10,
          }}
        >
          Engineered by Akash Jadon &bull;{" "}
          <a
            href="https://evolnex.digital"
            target="_blank"
            rel="noopener noreferrer"
            style={{ textDecoration: "none", color: "#d9b06a" }}
          >
            Evolnex.Digital
          </a>
          <span style={{ color: "#6e6b78", letterSpacing: "normal", marginTop: "3px", display: "block", textTransform: "none" }}>
            Astra is AI and can make mistakes · Secured by Supabase
          </span>
        </div>
      </div>
    );
  }
);
LandingPage.displayName = "LandingPage";

// ============================================================================
// MAIN APP COMPONENT
// ============================================================================
const supabase = createBrowserClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://dummy.supabase.co",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "dummy-key"
);

export default function AstraApp() {
  const {
    user,
    setUser,
    messages,
    addMessage,
    updateMessage,
    clearMessages,
    setMessages,
    activeEngine,
    setActiveEngine,
    devMode,
    setDevMode,
    tokensLeft,
    currentChatId,
    setCurrentChatId,
    chatHistory,
    setChatHistory,
    addChatToHistory,
    renameChatInHistory,
    deleteChatFromHistory,
    isWebSearchActive,
    setWebSearchActive,
    activePlugin,
    setActivePlugin,
    imageTier,
    setImageTier,
    pushCanvasHistory,
    deductTokens,
  } = useChatStore();

  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isOAuthPending, setIsOAuthPending] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authNotice, setAuthNotice] = useState("");
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const [input, setInput] = useState("");
  const [isUncensored, setIsUncensored] = useState(false);
  const [showCanvas, setShowCanvas] = useState(false);
  const [canvasCode, setCanvasCode] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [liveStreamId, setLiveStreamId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [showServerBusy, setShowServerBusy] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [showcaseView, setShowcaseView] = useState<"chat" | "settings">("chat");
  const [showcaseNav, setShowcaseNav] = useState<"identity" | "compute" | "params">("identity");
  const [appLock, setAppLock] = useState(true);
  const [astraLimits, setAstraLimits] = useState<AstraLimits | null>(null);

  // Support deep link ?mode=canvas|agent|vision|thinking
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mode = new URLSearchParams(window.location.search).get("mode")?.toLowerCase();
    if (mode === "canvas" || mode === "cowork") setActiveEngine("cowork");
    else if (mode === "agent" || mode === "apex") setActiveEngine("apex");
    else if (mode === "vision") setActiveEngine("vision");
    else if (mode === "thinking" || mode === "think") setActiveEngine("thinking");
  }, [setActiveEngine]);

  const handleGoogleLogin = async () => {
    setAuthError("");
    setIsOAuthPending(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/` },
    });
    if (error) {
      setAuthError(error.message);
      setIsOAuthPending(false);
    }
  };

  const handleManualLogin = async (email: string, pass: string, mode: string, name?: string) => {
    setAuthError("");
    setAuthNotice("");
    setIsOAuthPending(true);
    try {
      if (mode === "signup") {
        const count = parseInt(localStorage.getItem("manual_signup_count") || "0", 10);
        if (count >= 3) {
          setAuthError("Signup limit exceeded for this device (max 3 accounts).");
          return;
        }
        const { error } = await supabase.auth.signUp({
          email,
          password: pass,
          options: { data: { name: name || "" } },
        });
        if (error) {
          setAuthError("Signup failed: " + error.message);
          return;
        }
        localStorage.setItem("manual_signup_count", (count + 1).toString());
        setAuthNotice("Account created! Check your email or sign in if confirmation is disabled.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password: pass });
        if (error) {
          setAuthError("Sign in failed: " + error.message);
        }
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setAuthError("Authentication error: " + msg);
    } finally {
      setIsOAuthPending(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      if (session?.user) {
        setUser({
          name: session.user.user_metadata?.full_name || session.user.user_metadata?.name || session.user.email?.split("@")[0] || "User",
          email: session.user.email || "",
          avatarUrl: session.user.user_metadata?.avatar_url,
        });
      }
      setIsAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUser({
          name: session.user.user_metadata?.full_name || session.user.user_metadata?.name || session.user.email?.split("@")[0] || "User",
          email: session.user.email || "",
          avatarUrl: session.user.user_metadata?.avatar_url,
        });
      } else {
        setUser(null);
      }
      setIsAuthLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [setUser]);

  const liveStreamContentRef = useRef("");
  const liveStreamThoughtRef = useRef("");
  const liveStreamStepsRef = useRef<string[]>([]);
  const rafPending = useRef(false);
  const lastRenderTimeRef = useRef(0);
  const lastCanvasRenderTimeRef = useRef(0);
  const [liveStreamData, setLiveStreamData] = useState<{ content: string; thought: string; steps: string[] }>({
    content: "",
    thought: "",
    steps: [],
  });
  const abortControllerRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const dragCounterRef = useRef(0);
  const isUserScrolledUpRef = useRef(false);

  const bumpStream = useCallback(() => {
    if (rafPending.current) return;
    rafPending.current = true;
    requestAnimationFrame(() => {
      rafPending.current = false;
      const now = performance.now();
      if (now - lastRenderTimeRef.current >= STREAM_RENDER_INTERVAL_MS) {
        lastRenderTimeRef.current = now;
        setLiveStreamData({
          content: liveStreamContentRef.current,
          thought: liveStreamThoughtRef.current,
          steps: [...liveStreamStepsRef.current],
        });
      }
    });
  }, []);

  const fetchWithAuth = useCallback(async (url: string, options: RequestInit = {}) => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const headers: Record<string, string> = { ...(options.headers as Record<string, string>) };
    if (session?.access_token) {
      headers["Authorization"] = `Bearer ${session.access_token}`;
    }
    return fetch(url, { ...options, headers });
  }, []);

  const handleAbortStream = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const fetchTokenBalance = useCallback(
    async (retries = 2) => {
      if (!user?.email) return;
      for (let i = 0; i <= retries; i++) {
        try {
          const res = await fetchWithAuth(`${BACKEND_URL}/v1/user/${encodeURIComponent(user.email)}/tokens`);
          if (!res.ok) {
            if (i < retries) {
              await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
              continue;
            }
            return;
          }
          const data: AstraLimits = await res.json();
          if (typeof data.tokens_left === "number") {
            useChatStore.setState({ tokensLeft: data.tokens_left });
            setAstraLimits(data);
          }
          return;
        } catch {
          if (i < retries) await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
        }
      }
    },
    [user, fetchWithAuth]
  );

  useEffect(() => {
    if (!user?.email) return;
    let active = true;
    (async () => {
      if (active) await fetchTokenBalance();
    })();
    return () => {
      active = false;
    };
  }, [user, fetchTokenBalance]);

  useEffect(() => {
    if (!user?.email) return;
    fetchWithAuth(`${BACKEND_URL}/v1/chats/${encodeURIComponent(user.email)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.chats) setChatHistory(data.chats);
      })
      .catch(() => {});
  }, [user?.email, fetchWithAuth, setChatHistory]);

  const handleChatScroll = useCallback(() => {
    if (!chatScrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = chatScrollRef.current;
    isUserScrolledUpRef.current = scrollHeight - scrollTop - clientHeight > 120;
  }, []);

  useEffect(() => {
    if (chatScrollRef.current && !isUserScrolledUpRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, liveStreamData]);

  const processFile = useCallback((file: File) => {
    if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
      setErrorMsg(`"${file.name}" exceeds ${MAX_FILE_SIZE_MB}MB.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (ev.target?.result) {
        setAttachments((prev) => [
          ...prev,
          {
            id: `att_${Date.now()}_${Math.random()}`,
            name: file.name,
            type: file.type,
            data: ev.target!.result as string,
            url: ev.target!.result as string,
          },
        ]);
      }
    };
    reader.readAsDataURL(file);
  }, []);

  useEffect(() => {
    const onEnter = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current++;
      if (e.dataTransfer?.types.includes("Files")) setIsDragging(true);
    };
    const onLeave = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current--;
      if (dragCounterRef.current <= 0) setIsDragging(false);
    };
    const onOver = (e: DragEvent) => e.preventDefault();
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = 0;
      setIsDragging(false);
      Array.from(e.dataTransfer?.files || []).forEach(processFile);
    };
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("dragover", onOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [processFile]);

  const initNewSequence = useCallback(() => {
    abortControllerRef.current?.abort();
    clearMessages();
    setCurrentChatId(null);
    setShowCanvas(false);
    setCanvasCode("");
    setErrorMsg("");
    liveStreamContentRef.current = "";
    liveStreamThoughtRef.current = "";
    liveStreamStepsRef.current = [];
    setLiveStreamId(null);
    setIsStreaming(false);
    setInput("");
    setAttachments([]);
    if (inputRef.current) inputRef.current.style.height = "auto";
  }, [clearMessages, setCurrentChatId]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "n") {
        e.preventDefault();
        initNewSequence();
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === "S") {
        e.preventDefault();
        handleAbortStream();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [handleAbortStream, initNewSequence]);

  const loadPastChat = async (chatId: string) => {
    try {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      liveStreamContentRef.current = "";
      liveStreamThoughtRef.current = "";
      liveStreamStepsRef.current = [];
      setLiveStreamId(null);
      setIsStreaming(false);
      setShowCanvas(false);
      setCanvasCode("");
      setErrorMsg("");

      const res = await fetchWithAuth(`${BACKEND_URL}/v1/chats/${chatId}/messages`);
      const data = await res.json();
      clearMessages();
      const loadedMsgs: Message[] = (data.messages || []).map(
        (m: { id: string; role: Message["role"]; content: string; thought?: string; engine?: string; timestamp: string }) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          thought: m.thought,
          engine: m.engine,
          timestamp: new Date(m.timestamp).getTime(),
        })
      );
      setMessages(loadedMsgs);
      setCurrentChatId(chatId);
      setIsMobileSidebarOpen(false);
    } catch {
      setErrorMsg("Failed to load conversation.");
    }
  };

  const renameChat = async (chatId: string, title: string) => {
    renameChatInHistory(chatId, title);
    await fetchWithAuth(`${BACKEND_URL}/v1/chats/${chatId}/title`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    }).catch(() => {});
  };

  const deleteChat = async (chatId: string) => {
    await fetchWithAuth(`${BACKEND_URL}/v1/chats/${chatId}`, { method: "DELETE" }).catch(() => {});
    deleteChatFromHistory(chatId);
    if (currentChatId === chatId) initNewSequence();
  };

  const toggleRecording = useCallback(async () => {
    if (isRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
        mediaRecorderRef.current.stop();
      }
      setIsRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      if (inputRef.current) {
        inputRef.current.placeholder = "Recording... Click mic again to transcribe";
      }

      mediaRecorder.onstop = async () => {
        if (inputRef.current) {
          inputRef.current.placeholder = "Transcribing audio with Astra...";
        }
        stream.getTracks().forEach((track) => track.stop());
        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        const formData = new FormData();
        formData.append("audio", audioBlob, "voice.webm");

        try {
          const res = await fetchWithAuth(`${BACKEND_URL}/v1/voice/transcribe`, {
            method: "POST",
            body: formData,
          });
          if (res.ok) {
            const data = await res.json();
            if (data.transcript) {
              setInput((prev) => (prev + " " + data.transcript).trim());
            } else {
              setErrorMsg("Voice transcription returned empty.");
            }
          } else {
            setErrorMsg("Failed to transcribe audio.");
          }
        } catch {
          setErrorMsg("Could not reach voice transcription server.");
        } finally {
          if (inputRef.current) {
            inputRef.current.placeholder = "Message Astra...";
          }
        }
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch {
      setErrorMsg("Microphone access denied. Please grant permissions.");
      setIsRecording(false);
    }
  }, [isRecording, fetchWithAuth]);

  const handleOpenCanvas = useCallback(
    (code: string) => {
      setCanvasCode(code);
      setShowCanvas(true);
      pushCanvasHistory(code);
    },
    [pushCanvasHistory]
  );

  const handlePinMessage = useCallback(
    (msgId: string) => {
      const cur = messages.find((m) => m.id === msgId)?.pinned;
      updateMessage(msgId, { pinned: !cur });
    },
    [messages, updateMessage]
  );

  const handleRateMessage = useCallback(
    (msgId: string, rating: "up" | "down") => {
      const msg = messages.find((m) => m.id === msgId);
      updateMessage(msgId, { rating: msg?.rating === rating ? undefined : rating });
    },
    [messages, updateMessage]
  );

  // ── STREAM HANDLER ────────────────────────────────────────────────────────
  const handleSystemSubmit = async (
    overrideInputParam?: string,
    overrideEngine?: EngineMode,
    overrideWebSearch?: boolean
  ) => {
    try {
      if (!user?.email) {
        setErrorMsg("Please sign in to chat.");
        return;
      }
      if (astraLimits && user?.email !== "mk074377@gmail.com") {
        if (astraLimits.h5_used >= 2000) {
          setErrorMsg("5-hour token limit (2,000) reached. Please wait or upgrade.");
          return;
        }
        if (astraLimits.d1_used >= 5000) {
          setErrorMsg("Daily token limit (5,000) reached. Please wait or upgrade.");
          return;
        }
        if (astraLimits.d7_used >= 30000) {
          setErrorMsg("Weekly token limit (30,000) reached. Please wait or upgrade.");
          return;
        }
      }

      const isStringOverride = typeof overrideInputParam === "string";
      const textInput = isStringOverride ? overrideInputParam : input;
      const effectiveInput = textInput.trim();
      if ((!effectiveInput && attachments.length === 0) || isStreaming) return;

      const baseEngine = overrideEngine || (activePlugin ? PLUGIN_TO_ENGINE[activePlugin] : activeEngine);
      const detected = baseEngine === "flash" ? detectBestEngine(effectiveInput) : null;
      const resolvedEngine: EngineMode = detected && detected !== "flash" ? detected : baseEngine;
      if (resolvedEngine !== activeEngine) setActiveEngine(resolvedEngine);

      const useWebSearch = overrideWebSearch !== undefined ? overrideWebSearch : isWebSearchActive;

      setErrorMsg("");
      isUserScrolledUpRef.current = false;
      liveStreamContentRef.current = "";
      liveStreamThoughtRef.current = "";
      liveStreamStepsRef.current = [];
      lastRenderTimeRef.current = 0;
      lastCanvasRenderTimeRef.current = 0;

      const userMsgId = `msg_${Date.now()}_u`;
      const astraMsgId = `msg_${Date.now()}_a`;
      const payloadAttachments = attachments.map((a) => ({
        id: a.id || `att_${Date.now()}_${Math.random()}`,
        name: a.name,
        type: a.type,
        url: a.data || a.url || "",
        data: a.data || a.url || "",
      }));

      addMessage({
        id: userMsgId,
        role: "user",
        content: effectiveInput,
        attachments: payloadAttachments,
        timestamp: Date.now(),
      });
      addMessage({
        id: astraMsgId,
        role: "astra",
        content: "",
        timestamp: Date.now() + 1,
        engine: resolvedEngine,
        agentSteps: [],
      });

      if (!isStringOverride) {
        setInput("");
        setAttachments([]);
      }
      if (isRecording) toggleRecording();

      let activeChatId = currentChatId;
      if (!activeChatId && user?.email) {
        try {
          const cRes = await fetchWithAuth(`${BACKEND_URL}/v1/chats/create`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ user_email: user.email, title: effectiveInput.substring(0, 40) }),
          });
          if (cRes.ok) {
            const cData = await cRes.json();
            activeChatId = cData.chat_id;
            setCurrentChatId(activeChatId);
            addChatToHistory({
              id: activeChatId!,
              title: cData.title || effectiveInput.substring(0, 40),
              created_at: new Date().toISOString(),
            });
          }
        } catch {
          // Local session continues if chat creation fails
        }
      }

      if (!isStringOverride && inputRef.current) {
        inputRef.current.style.height = "auto";
      }

      setIsStreaming(true);
      setLiveStreamId(astraMsgId);

      if (activeChatId) {
        fetchWithAuth(`${BACKEND_URL}/v1/messages/save`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: activeChatId, role: "user", content: effectiveInput }),
        }).catch(() => {});
      }

      const history = [
        ...messages.filter((m) => m.content).map((m) => ({
          role: m.role === "astra" ? "assistant" : "user",
          content: m.content,
        })),
        { role: "user", content: effectiveInput },
      ];

      const controller = new AbortController();
      abortControllerRef.current = controller;
      const startMs = Date.now();

      try {
        const res = await fetchWithAuth(`${BACKEND_URL}/v1/chat/streaming`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            user_id: user?.email || "guest",
            mode: resolvedEngine,
            is_uncensored: isUncensored,
            web_search: useWebSearch,
            chat_id: activeChatId,
            messages: history,
            attachments: payloadAttachments.length > 0 ? payloadAttachments : undefined,
          }),
        });

        if (!res.ok) {
          let detail = `Backend returned HTTP ${res.status}`;
          try {
            const errJson = await res.json();
            if (errJson?.detail) detail = String(errJson.detail);
          } catch {
            // Keep default HTTP message
          }
          if (res.status === 429) {
            setErrorMsg(detail);
            updateMessage(astraMsgId, { content: `*Rate limit reached:* ${detail}` });
            return;
          }
          throw new Error(detail);
        }

        const reader = res.body!.getReader();
        const decoder = new TextDecoder("utf-8");
        let totalStream = "";
        let totalThought = "";
        let sseBuffer = "";
        let didGenerateImage = false;

        while (true) {
          if (controller.signal.aborted) break;
          const { value, done } = await reader.read();
          if (done || controller.signal.aborted) break;
          sseBuffer += decoder.decode(value, { stream: true });
          const events = sseBuffer.split(/\r?\n\r?\n/);
          sseBuffer = events.pop() ?? "";

          for (const event of events) {
            if (controller.signal.aborted) break;
            const dataLine = event.split(/\r?\n/).find((l) => l.trim().startsWith("data:"));
            if (!dataLine) continue;
            const raw = dataLine.slice(dataLine.indexOf("data:") + 5).trim();
            if (!raw || raw === "[DONE]") continue;
            try {
              const data = JSON.parse(raw);
              if (data.error_popup) setShowServerBusy(true);
              if (data.token) {
                totalStream += data.token;
                liveStreamContentRef.current = totalStream;
                bumpStream();
              }
              if (data.thought) {
                totalThought += data.thought;
                liveStreamThoughtRef.current = totalThought;
                bumpStream();
              }
              if (data.agentSteps) {
                liveStreamStepsRef.current = data.agentSteps;
                bumpStream();
              }
              if (data.imagePayload || data.image) {
                didGenerateImage = true;
                updateMessage(astraMsgId, { imagePayload: data.imagePayload || data.image });
              }
              if (resolvedEngine === "cowork" && data.artifact) {
                const now = performance.now();
                if (now - lastCanvasRenderTimeRef.current >= STREAM_RENDER_INTERVAL_MS) {
                  lastCanvasRenderTimeRef.current = now;
                  setCanvasCode(totalStream);
                  setShowCanvas(true);
                }
              }
            } catch {
              // Ignore malformed SSE chunks
            }
          }
        }

        if (controller.signal.aborted) return;
        if (resolvedEngine === "cowork") setCanvasCode(totalStream);

        const latencyMs = Date.now() - startMs;
        let usedTokens = 0;
        let finalEngine: EngineMode = resolvedEngine;
        if (didGenerateImage) {
          usedTokens = 500;
          finalEngine = "vision";
        } else if (resolvedEngine === "vision") {
          usedTokens = 500;
        } else {
          usedTokens = Math.ceil(totalStream.length / 4) + Math.ceil(totalThought.length / 4) + 10;
          if (resolvedEngine === "thinking" || resolvedEngine === "mind") usedTokens = 0;
          if (resolvedEngine === "cowork" || resolvedEngine === "apex") usedTokens *= 3;
        }

        deductTokens(usedTokens);
        setAstraLimits((prev) =>
          prev
            ? {
                ...prev,
                h5_used: prev.h5_used + usedTokens,
                d1_used: prev.d1_used + usedTokens,
                d7_used: prev.d7_used + usedTokens,
                tokens_left: Math.max(0, prev.tokens_left - usedTokens),
              }
            : prev
        );

        updateMessage(astraMsgId, {
          content: totalStream,
          thought: totalThought || undefined,
          agentSteps: liveStreamStepsRef.current.length > 0 ? liveStreamStepsRef.current : undefined,
          metrics: { tokensUsed: usedTokens, latencyMs },
        });

        if (activeChatId) {
          fetchWithAuth(`${BACKEND_URL}/v1/messages/save`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: activeChatId,
              role: "astra",
              content: totalStream,
              thought: totalThought || undefined,
              engine: finalEngine,
              tokens_used: usedTokens,
              user_email: user?.email,
            }),
          }).catch(() => {});
        }

        if (resolvedEngine === "cowork" && totalStream) {
          setCanvasCode(totalStream);
          pushCanvasHistory(totalStream);
        }

        if (resolvedEngine !== "cowork" && typeof window !== "undefined" && window.innerWidth >= 768) {
          const hasHtml = /```html[\s\S]*?```/i.test(totalStream) || /<html[\s\S]*?>/i.test(totalStream);
          if (hasHtml) {
            setCanvasCode(extractHtmlDocument(totalStream));
            setShowCanvas(true);
          }
        }
      } catch (err) {
        const errorObj = err as Error;
        if (errorObj.name === "AbortError" || controller.signal.aborted) return;
        const msg = errorObj.message || "Request failed. Please check backend connectivity.";
        setErrorMsg(msg);
        updateMessage(astraMsgId, { content: `**[Request Error]** ${msg}` });
      } finally {
        setLiveStreamData({ content: "", thought: "", steps: [] });
        setLiveStreamId(null);
        liveStreamContentRef.current = "";
        liveStreamThoughtRef.current = "";
        liveStreamStepsRef.current = [];
        setIsStreaming(false);
        abortControllerRef.current = null;
        if (typeof window !== "undefined" && window.innerWidth > 768) inputRef.current?.focus();
        setTimeout(() => fetchTokenBalance(), 1500);
      }
    } catch (e) {
      console.error("Outer submit error:", e);
    }
  };

  const handleRegenerate = () => {
    if (isStreaming) return;
    const msgs = [...messages];
    if (msgs[msgs.length - 1]?.role !== "user") msgs.pop();
    const lastUser = [...msgs].reverse().find((m) => m.role === "user");
    if (!lastUser) return;
    setMessages(msgs);
    handleSystemSubmit(lastUser.content);
  };

  const displayMessages = useMemo(
    () => (isStreaming && liveStreamId ? messages.filter((m) => m.id !== liveStreamId) : messages),
    [messages, isStreaming, liveStreamId]
  );

  const lastAstraMsgId = useMemo(() => {
    const a = displayMessages.filter((m) => m.role === "astra" && m.content);
    return a[a.length - 1]?.id ?? null;
  }, [displayMessages]);

  const streamingActive = isStreaming && Boolean(liveStreamId);

  if (!user) {
    if (isAuthLoading || isOAuthPending) {
      return (
        <div
          className="astra-root fixed inset-0 z-[1000] flex flex-col items-center justify-center bg-[#0A0A0C]"
          style={{ minHeight: "100dvh" }}
        >
          <HamsterLoader />
          <h3 className="mt-10 text-lg font-bold text-[var(--gold)] animate-pulse tracking-widest uppercase">
            Initializing Astra OS...
          </h3>
        </div>
      );
    }
    return (
      <div className="astra-root" style={{ minHeight: "100dvh" }}>
        <style>{styleSheet}</style>
        <LandingPage
          onLogin={handleGoogleLogin}
          onManualLogin={handleManualLogin}
          authError={authError}
          authNotice={authNotice}
        />
      </div>
    );
  }

  const currentEngineSpec = ENGINES.find((e) => e.id === activeEngine) || ENGINES[0];

  return (
    <div
      className="astra-root"
      style={{ height: "100dvh", position: "relative", overflow: "hidden", display: "flex", flexDirection: "column" }}
    >
      <style>{styleSheet}</style>

      <AnimatePresence>
        {showServerBusy && (
          <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="relative bg-[#0A0A0C] border border-white/10 rounded-3xl overflow-hidden max-w-[460px] w-full flex flex-col"
            >
              <div
                className="h-[200px] w-full bg-cover bg-center"
                style={{ backgroundImage: "url('/server_busy_graphic.png')" }}
              />
              <div className="p-7 flex flex-col items-center text-center relative z-10 bg-gradient-to-t from-[#0A0A0C] to-transparent -mt-8">
                <div className="w-11 h-11 rounded-full bg-red-500/20 flex items-center justify-center mb-3 border border-red-500/30">
                  <AlertTriangle className="w-5 h-5 text-red-500" />
                </div>
                <h2 className="text-xl font-bold text-white mb-2">Providers Temporarily Exhausted</h2>
                <p className="text-sm text-white/60 mb-6">
                  Upstream inference providers failed to respond for this turn. Retry or switch to another engine mode.
                </p>
                <div className="flex gap-3 w-full">
                  <button
                    onClick={() => setShowServerBusy(false)}
                    className="flex-1 py-2.5 bg-white/10 text-white font-semibold rounded-xl hover:bg-white/15 transition-all border border-white/10"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <DragDropOverlay active={isDragging} />

      <div
        style={{
          position: "absolute",
          width: 560,
          height: 560,
          right: -160,
          bottom: -160,
          background: "radial-gradient(circle, var(--gold-glow), transparent 70%)",
          filter: "blur(50px)",
          pointerEvents: "none",
        }}
      />

      <div className="flex-col md:flex-row" style={{ position: "relative", zIndex: 1, display: "flex", flex: 1, minHeight: 0 }}>
        {showcaseView === "settings" ? (
          <>
            <div
              className="w-full md:w-[260px] p-4 md:p-[28px_20px] border-b md:border-b-0 md:border-r border-[var(--hairline)] flex flex-row md:flex-col overflow-x-auto flex-shrink-0"
              style={{ background: "var(--void)" }}
            >
              <div className="hidden md:block astra-label mb-[18px]">Core Settings</div>
              <div className="flex flex-row md:flex-col gap-2 md:gap-4 flex-1">
                <NavItem icon={Shield} label="Identity & Security" active={showcaseNav === "identity"} onClick={() => setShowcaseNav("identity")} />
                <NavItem icon={Box} label="Compute Allocation" active={showcaseNav === "compute"} onClick={() => setShowcaseNav("compute")} />
                <NavItem icon={SlidersHorizontal} label="System Parameters" active={showcaseNav === "params"} onClick={() => setShowcaseNav("params")} />
              </div>
              <div className="hidden md:block flex-1" />
              <div className="hidden md:flex items-center justify-between text-[11px] text-[var(--ink-faint)] mt-4">
                <span>ASTRA OS V22.1</span>
                <span className="flex items-center gap-[6px] text-[#4ade80]">
                  <span className="astra-pulse w-[6px] h-[6px] rounded-full bg-[#4ade80]" />
                  ONLINE
                </span>
              </div>
            </div>

            <div className="astra-scroll w-full flex-1 overflow-auto p-4 md:p-8 flex justify-center">
              <div
                style={{
                  width: "100%",
                  maxWidth: 780,
                  borderRadius: 28,
                  border: "1px solid var(--gold-line)",
                  background: "var(--panel)",
                  padding: 32,
                  position: "relative",
                  height: "fit-content",
                  marginTop: 12,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    paddingBottom: 20,
                    marginBottom: 24,
                    borderBottom: "1px solid var(--hairline)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <Shield size={18} style={{ color: "var(--gold)" }} />
                    <span className="astra-label" style={{ fontSize: 15, letterSpacing: "0.2em" }}>
                      {showcaseNav === "identity"
                        ? "Identity Matrix"
                        : showcaseNav === "compute"
                        ? "Compute Allocation"
                        : "System Parameters"}
                    </span>
                  </div>
                  <button
                    onClick={() => setShowcaseView("chat")}
                    className="astra-focus"
                    style={{ background: "none", border: "none", color: "var(--ink-dim)", cursor: "pointer", display: "flex" }}
                  >
                    <X size={18} />
                  </button>
                </div>

                {showcaseNav === "identity" && (
                  <>
                    <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 28 }}>
                      <div
                        style={{
                          width: 64,
                          height: 64,
                          borderRadius: "50%",
                          padding: 3,
                          background: "linear-gradient(135deg, var(--gold-soft), var(--gold))",
                          flexShrink: 0,
                        }}
                      >
                        <div
                          style={{
                            width: "100%",
                            height: "100%",
                            borderRadius: "50%",
                            background: "radial-gradient(circle at 30% 30%, #a78bfa, #6d28d9)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <span className="astra-serif" style={{ fontSize: 24, color: "#fff" }}>
                            {user.name?.charAt(0)?.toUpperCase() || "U"}
                          </span>
                        </div>
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="astra-serif" style={{ fontSize: 26, fontWeight: 600, color: "var(--ink)" }}>
                          {user.name || "User"}
                        </div>
                        <div style={{ fontSize: 13, color: "var(--ink-dim)", marginTop: 2 }}>{user.email}</div>
                      </div>
                      <button
                        onClick={async () => {
                          await supabase.auth.signOut();
                          setUser(null);
                        }}
                        className="astra-focus"
                        title="Sign out"
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 10,
                          border: "1px solid var(--hairline)",
                          background: "var(--card)",
                          color: "var(--ink-dim)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <LogOut size={15} />
                      </button>
                    </div>

                    <div
                      style={{
                        borderRadius: 18,
                        border: "1px solid rgba(94,234,212,0.2)",
                        background: "linear-gradient(135deg, rgba(94,234,212,0.07), rgba(21,20,26,0.4))",
                        padding: 18,
                        marginBottom: 24,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                        <Monitor size={15} style={{ color: "var(--teal)" }} />
                        <span className="astra-label" style={{ fontSize: 10 }}>
                          Active Neural Session
                        </span>
                      </div>
                      <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 4, color: "var(--ink)" }}>
                        {tokensLeft.toLocaleString()} credits tracked
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "#4ade80", fontWeight: 600 }}>
                        <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#4ade80" }} />
                        SUPABASE AUTH VERIFIED
                      </div>
                    </div>

                    <SectionLabel icon={Shield}>Security Parameters</SectionLabel>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        borderRadius: 18,
                        border: "1px solid var(--hairline)",
                        background: "var(--card)",
                        padding: 18,
                        marginBottom: 14,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                        <div
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 12,
                            background: "var(--card-hi)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                          }}
                        >
                          <Lock size={17} style={{ color: "var(--gold)" }} />
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 14.5, marginBottom: 2, color: "var(--ink)" }}>
                            App Lock Engine
                          </div>
                          <div style={{ fontSize: 12.5, color: "var(--ink-dim)" }}>
                            Require verified JWT session for directives
                          </div>
                        </div>
                      </div>
                      <ToggleSwitch on={appLock} onToggle={() => setAppLock(!appLock)} />
                    </div>

                    <div
                      className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 md:gap-0"
                      style={{
                        padding: 18,
                        borderRadius: 16,
                        border: "1px solid rgba(248,113,113,0.2)",
                        background: "rgba(248,113,113,0.05)",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                        <div
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 10,
                            background: "rgba(248,113,113,0.1)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <AlertTriangle size={17} style={{ color: "var(--danger)" }} />
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 14.5, color: "var(--danger)", marginBottom: 2 }}>
                            Clear All Conversations
                          </div>
                          <div style={{ fontSize: 12.5, color: "#c99" }}>
                            Deletes your conversation history from Supabase and local storage
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={async () => {
                          if (window.confirm("Delete all conversations permanently?")) {
                            if (user?.email) {
                              await fetchWithAuth(`${BACKEND_URL}/v1/chats/user/${encodeURIComponent(user.email)}/all`, {
                                method: "DELETE",
                              }).catch(() => {});
                            }
                            clearMessages();
                            setChatHistory([]);
                            initNewSequence();
                          }
                        }}
                        className="astra-focus w-full md:w-auto text-center"
                        style={{
                          padding: "9px 18px",
                          borderRadius: 10,
                          border: "1px solid rgba(248,113,113,0.5)",
                          background: "transparent",
                          color: "var(--danger)",
                          fontSize: 13,
                          fontWeight: 600,
                        }}
                      >
                        Execute Purge
                      </button>
                    </div>
                  </>
                )}

                {showcaseNav === "compute" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
                    <SectionLabel icon={Box}>Default Neural Engine</SectionLabel>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
                      {ENGINES.map((engine) => (
                        <button
                          key={engine.id}
                          onClick={() => {
                            setActiveEngine(engine.id);
                            setActivePlugin(null);
                            setShowcaseView("chat");
                          }}
                          className="astra-focus"
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            padding: "14px 16px",
                            borderRadius: 14,
                            border: `1px solid ${activeEngine === engine.id ? "var(--gold)" : "var(--hairline)"}`,
                            background: activeEngine === engine.id ? "rgba(217,176,106,0.12)" : "var(--card)",
                            color: activeEngine === engine.id ? "var(--gold-soft)" : "var(--ink)",
                            fontWeight: 600,
                            fontSize: 13.5,
                          }}
                        >
                          <engine.icon size={15} style={{ color: engine.color }} />
                          {engine.label}
                        </button>
                      ))}
                    </div>

                    <SectionLabel icon={Layers}>Mode Preset Shortcut</SectionLabel>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
                      {([null, "agent", "code", "deepseek", "image"] as PluginMode[]).map((plugin) => (
                        <button
                          key={plugin || "none"}
                          onClick={() => {
                            setActivePlugin(plugin);
                            if (plugin) setActiveEngine(PLUGIN_TO_ENGINE[plugin]);
                            setShowcaseView("chat");
                          }}
                          className="astra-focus"
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 12,
                            padding: "14px 16px",
                            borderRadius: 14,
                            border: `1px solid ${activePlugin === plugin ? "var(--teal)" : "var(--hairline)"}`,
                            background: activePlugin === plugin ? "rgba(94,234,212,0.1)" : "var(--card)",
                            color: activePlugin === plugin ? "var(--teal)" : "var(--ink)",
                            fontWeight: 600,
                            fontSize: 13.5,
                            textTransform: "capitalize",
                          }}
                        >
                          {plugin ? `${plugin} Preset` : "Auto / Default"}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {showcaseNav === "params" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
                    <SectionLabel icon={SlidersHorizontal}>System Parameters</SectionLabel>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        borderRadius: 18,
                        border: "1px solid var(--hairline)",
                        background: "var(--card)",
                        padding: 18,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                        <div
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 12,
                            background: "var(--card-hi)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Monitor size={17} style={{ color: "var(--ink)" }} />
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 14.5, marginBottom: 2, color: "var(--ink)" }}>
                            Developer Mode
                          </div>
                          <div style={{ fontSize: 12.5, color: "var(--ink-dim)" }}>
                            Show engine & timing telemetry on replies
                          </div>
                        </div>
                      </div>
                      <ToggleSwitch on={devMode} onToggle={() => setDevMode(!devMode)} />
                    </div>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        borderRadius: 18,
                        border: "1px solid var(--hairline)",
                        background: "var(--card)",
                        padding: 18,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                        <div
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 12,
                            background: "var(--card-hi)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Globe size={17} style={{ color: "var(--teal)" }} />
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 14.5, marginBottom: 2, color: "var(--ink)" }}>
                            Always Web Search
                          </div>
                          <div style={{ fontSize: 12.5, color: "var(--ink-dim)" }}>
                            Ground every turn in live DuckDuckGo results
                          </div>
                        </div>
                      </div>
                      <ToggleSwitch on={isWebSearchActive} onToggle={() => setWebSearchActive(!isWebSearchActive)} />
                    </div>

                    <SectionLabel icon={ImageIcon}>Image Generation Quality</SectionLabel>
                    <div style={{ display: "flex", gap: 12 }}>
                      {(["quick", "studio", "cinematic"] as ImageTier[]).map((tier) => (
                        <button
                          key={tier}
                          onClick={() => setImageTier(tier)}
                          className="astra-focus"
                          style={{
                            flex: 1,
                            padding: "14px 18px",
                            borderRadius: 14,
                            border: `1px solid ${imageTier === tier ? "var(--gold)" : "var(--hairline)"}`,
                            background: imageTier === tier ? "rgba(217,176,106,0.12)" : "var(--card)",
                            color: imageTier === tier ? "var(--gold)" : "var(--ink)",
                            textAlign: "center",
                            fontWeight: 600,
                            fontSize: 14,
                            textTransform: "capitalize",
                          }}
                        >
                          {tier}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          <>
            {isMobileSidebarOpen && (
              <div
                className="md:hidden fixed inset-0 z-[40] bg-black/60 backdrop-blur-sm transition-opacity"
                onClick={() => setIsMobileSidebarOpen(false)}
              />
            )}

            <div
              className={`fixed inset-y-0 left-0 z-[50] md:relative transform transition-transform duration-300 ease-in-out ${
                isMobileSidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
              }`}
            >
              <Sidebar
                chatHistory={chatHistory}
                currentChatId={currentChatId}
                onLoadChat={(id) => loadPastChat(id)}
                onRenameChat={renameChat}
                onDeleteChat={deleteChat}
                onNewChat={() => {
                  initNewSequence();
                  setIsMobileSidebarOpen(false);
                }}
                onExport={() => exportChat(messages, "markdown")}
                hasMessages={messages.length > 0}
                user={user}
                limits={astraLimits}
                onSettings={() => {
                  setShowcaseView("settings");
                  setIsMobileSidebarOpen(false);
                }}
                onCloseMobile={() => setIsMobileSidebarOpen(false)}
              />
            </div>

            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                position: "relative",
                minWidth: 0,
                minHeight: 0,
                transition: "all 0.3s cubic-bezier(0.16, 1, 0.3, 1)",
              }}
              className={`w-full ${showCanvas ? "md:pr-[48vw] lg:pr-[45vw] xl:pr-[42vw]" : ""}`}
            >
              {/* Sleek top workspace header */}
              <div
                style={{
                  height: 52,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "0 18px",
                  borderBottom: "1px solid var(--hairline)",
                  background: "rgba(8,8,11,0.8)",
                  backdropFilter: "blur(12px)",
                  flexShrink: 0,
                }}
              >
                <div className="flex items-center gap-2.5">
                  <button
                    className="md:hidden p-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-white/80"
                    onClick={() => setIsMobileSidebarOpen(true)}
                    aria-label="Open sidebar"
                  >
                    <Menu size={18} />
                  </button>
                  <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--panel)] border border-[var(--hairline)] text-xs">
                    <currentEngineSpec.icon size={13} style={{ color: currentEngineSpec.color }} />
                    <span className="font-semibold text-[var(--ink)]">{currentEngineSpec.label}</span>
                    {isWebSearchActive && <span className="text-[var(--teal)]">· Web</span>}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {canvasCode && (
                    <button
                      onClick={() => setShowCanvas((p) => !p)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[rgba(94,234,212,0.3)] bg-[rgba(94,234,212,0.08)] text-[var(--teal)] text-xs font-semibold hover:bg-[rgba(94,234,212,0.16)] transition-all"
                    >
                      <PanelRight size={14} />
                      {showCanvas ? "Hide Canvas" : "Open Canvas"}
                    </button>
                  )}
                  <button
                    onClick={() => setShowcaseView("settings")}
                    className="p-2 rounded-xl text-[var(--ink-dim)] hover:text-[var(--ink)] hover:bg-white/5 transition-colors"
                    title="Settings"
                  >
                    <Settings size={16} />
                  </button>
                </div>
              </div>

              <div
                ref={chatScrollRef}
                onScroll={handleChatScroll}
                className="flex-1 overflow-y-auto astra-scroll"
                style={{ padding: "20px 24px" }}
              >
                {messages.length === 0 && !streamingActive ? (
                  <WelcomeScreen
                    user={user}
                    onStarter={(prompt, engine, web) => {
                      setActiveEngine(engine);
                      if (web !== undefined) setWebSearchActive(web);
                      setInput(prompt);
                      setTimeout(() => inputRef.current?.focus(), 40);
                    }}
                  />
                ) : (
                  <div style={{ maxWidth: 820, margin: "0 auto", width: "100%", padding: "12px 4px" }}>
                    {displayMessages.map((msg) => (
                      <MessageBlock
                        key={msg.id}
                        msg={msg}
                        isLast={msg.id === lastAstraMsgId}
                        isStreaming={streamingActive && msg.id === liveStreamId}
                        onOpenCanvas={handleOpenCanvas}
                        onRegenerate={msg.id === lastAstraMsgId ? handleRegenerate : undefined}
                        onPin={msg.role !== "user" ? handlePinMessage : undefined}
                        onRate={msg.role !== "user" ? handleRateMessage : undefined}
                        activeEngine={activeEngine}
                      />
                    ))}
                    {streamingActive && (
                      <LiveStreamBlock
                        rawContent={liveStreamData.content}
                        rawThought={liveStreamData.thought}
                        steps={liveStreamData.steps}
                        activeEngine={activeEngine}
                        onOpenCanvas={handleOpenCanvas}
                      />
                    )}
                    {errorMsg && (
                      <div
                        style={{
                          marginBottom: 16,
                          display: "flex",
                          alignItems: "center",
                          gap: 12,
                          padding: "12px 16px",
                          background: "rgba(248,113,113,0.1)",
                          border: "1px solid rgba(248,113,113,0.25)",
                          borderRadius: 12,
                          color: "var(--danger)",
                          fontSize: 13,
                        }}
                      >
                        <AlertTriangle style={{ width: 16, height: 16, flexShrink: 0 }} />
                        <span>{errorMsg}</span>
                        <button
                          onClick={() => setErrorMsg("")}
                          style={{
                            marginLeft: "auto",
                            color: "var(--danger)",
                            opacity: 0.7,
                            background: "none",
                            border: "none",
                            display: "flex",
                          }}
                        >
                          <X style={{ width: 16, height: 16 }} />
                        </button>
                      </div>
                    )}
                    <div ref={messagesEndRef} />
                  </div>
                )}
              </div>

              <div style={{ position: "relative", zIndex: 10 }}>
                <InputDock
                  input={input}
                  setInput={setInput}
                  isStreaming={isStreaming}
                  isUncensored={isUncensored}
                  setIsUncensored={setIsUncensored}
                  webSearchActive={isWebSearchActive}
                  setWebSearchActive={setWebSearchActive}
                  attachments={attachments}
                  setAttachments={setAttachments}
                  fileInputRef={fileInputRef}
                  onSubmit={() => handleSystemSubmit()}
                  onAbort={handleAbortStream}
                  inputRef={inputRef}
                  activeEngine={activeEngine}
                  setActiveEngine={setActiveEngine}
                  isRecording={isRecording}
                  toggleRecording={toggleRecording}
                  onFileError={(msg) => setErrorMsg(msg)}
                />
              </div>
            </div>
          </>
        )}
      </div>

      <AnimatePresence>
        {showCanvas && (
          <div style={{ position: "fixed", top: 0, right: 0, height: "100vh", zIndex: 30 }}>
            <CanvasPanel code={canvasCode} isStreaming={isStreaming} onClose={() => setShowCanvas(false)} />
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
