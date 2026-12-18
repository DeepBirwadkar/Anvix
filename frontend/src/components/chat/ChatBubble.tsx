"use client";

import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import { Copy, Check, Trash2, Bot, User, Sparkles } from "lucide-react";
import CitationPill from "./CitationPill";

export interface Citation {
  title: string;
  page: number;
  confidence: number;
}

interface ChatBubbleProps {
  id?: string;
  role: "user" | "assistant";
  content: string;
  timestamp?: string;
  citations?: Citation[];
  onDelete?: () => void;
}

export default function ChatBubble({
  role,
  content,
  timestamp,
  citations = [],
  onDelete,
}: ChatBubbleProps) {
  const isUser = role === "user";
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={`flex gap-3 group w-full ${isUser ? "flex-row-reverse" : "flex-row"}`}>
      {/* Avatar */}
      <div
        className={`w-9 h-9 rounded-2xl flex items-center justify-center text-xs shrink-0 font-bold select-none border-2 border-[#1d1b2e] shadow-[0_2px_0_#1d1b2e] ${
          isUser
            ? "bg-[#ffc53d] text-[#1d1b2e]"
            : "bg-[#fffdf7] text-[#1d1b2e]"
        }`}
      >
        {isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
      </div>

      {/* Message Body */}
      <div className={`max-w-[85%] sm:max-w-[78%] flex flex-col ${isUser ? "items-end" : "items-start"}`}>
        <div
          className={`px-4 py-3 rounded-2xl text-xs sm:text-sm leading-relaxed border-2 border-[#1d1b2e] shadow-[0_4px_0_#1d1b2e] ${
            isUser
              ? "bg-[#ffc53d] text-[#1d1b2e] rounded-tr-sm font-semibold"
              : "bg-[#fffdf7] text-[#1d1b2e] rounded-tl-sm"
          }`}
        >
          {isUser ? (
            <p className="whitespace-pre-wrap break-words">{content}</p>
          ) : (
            <div className="prose max-w-none text-xs sm:text-sm break-words space-y-2 text-[#1d1b2e]">
              <ReactMarkdown
                components={{
                  p: ({ children }) => <p className="leading-relaxed mb-2 last:mb-0 text-[#1d1b2e]">{children}</p>,
                  strong: ({ children }) => <strong className="font-bold text-[#1d1b2e]">{children}</strong>,
                  ul: ({ children }) => <ul className="list-disc list-inside space-y-1 mb-2 text-[#1d1b2e]">{children}</ul>,
                  ol: ({ children }) => <ol className="list-decimal list-inside space-y-1 mb-2 text-[#1d1b2e]">{children}</ol>,
                  li: ({ children }) => <li className="text-[#1d1b2e]">{children}</li>,
                  h1: ({ children }) => <h1 className="text-base font-display font-bold text-[#1d1b2e] mt-2 mb-1">{children}</h1>,
                  h2: ({ children }) => <h2 className="text-sm font-display font-bold text-[#1d1b2e] mt-2 mb-1">{children}</h2>,
                  h3: ({ children }) => <h3 className="text-xs font-display font-bold text-[#1d1b2e] mt-1 mb-0.5">{children}</h3>,
                  blockquote: ({ children }) => (
                    <blockquote className="border-l-4 border-[#ffc53d] bg-[#fff1c2] rounded-r-xl p-2.5 font-medium text-[#3c3852] my-2">
                      {children}
                    </blockquote>
                  ),
                  code: ({ className, children }) => {
                    const isMultiline = String(children).includes("\n");
                    return isMultiline ? (
                      <div className="relative my-2 rounded-xl bg-[#fff1c2] border-2 border-[#1d1b2e] p-3 overflow-x-auto font-mono text-xs text-[#1d1b2e] shadow-[0_2px_0_#1d1b2e]">
                        <code>{children}</code>
                      </div>
                    ) : (
                      <code className="px-1.5 py-0.5 rounded-md bg-[#fff1c2] border border-[#1d1b2e] text-[#1d1b2e] font-mono text-[11px] font-bold">
                        {children}
                      </code>
                    );
                  },
                }}
              >
                {content}
              </ReactMarkdown>
            </div>
          )}

          {/* Citations if available */}
          {!isUser && citations.length > 0 && (
            <div className="mt-3 pt-2.5 border-t-2 border-[#1d1b2e]/15 flex flex-wrap gap-1.5">
              {citations.map((c, idx) => (
                <CitationPill key={idx} title={c.title} page={c.page} confidence={c.confidence} />
              ))}
            </div>
          )}
        </div>

        {/* Message Footer Actions */}
        <div className="flex items-center gap-2 mt-1.5 px-1">
          {timestamp && <span className="text-[#5b5670] text-[10px] font-mono font-semibold">{timestamp}</span>}

          {!isUser && (
            <button
              type="button"
              onClick={handleCopy}
              className="text-[#5b5670] hover:text-[#1d1b2e] transition-colors p-1 rounded-lg hover:bg-[#fff1c2]"
              title="Copy response"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#2fb27a]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="text-[#5b5670] hover:text-red-600 transition-colors p-1 rounded-lg hover:bg-red-50"
              title="Delete message"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
