"use client";

import { AnvixLogo, AnvixIcon } from "@/components/ui/AnvixLogo";


import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import {
  LayoutDashboard,
  Sparkles,
  MessageSquare,
  FileText,
  Brain,
  Theater,
  BarChart3,
  PenTool,
  Gem,
  CreditCard,
  User,
  Zap,
  KeyRound,
  Search,
  Mic,
  Bell,
  Menu,
  X,
  Settings,
  LogOut,
  ChevronDown,
  BookOpen,
  ArrowRight,
  Clock,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { Button, IconButton, buttonVariants } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import AdaAssistantModal from "@/components/ada/AdaAssistantModal";

interface UserProfile {
  id?: string;
  name: string;
  email: string;
  role: string;
}

const NAV_ITEMS = [
  { href: "/home", label: "Dashboard", icon: LayoutDashboard },
  { href: "/study", label: "AI Workspace", icon: Sparkles },
  { href: "/chat", label: "Chat", icon: MessageSquare },
  { href: "/ocr", label: "OCR & Notes", icon: FileText },
  { href: "/memory", label: "Learning Twin", icon: Brain },
  { href: "/scenario", label: "Scenarios", icon: Theater },
  { href: "/evaluate", label: "Evaluate", icon: BarChart3 },
  { href: "/canvas", label: "Whiteboard", icon: PenTool },
  { href: "/pricing", label: "Pricing", icon: Gem },
  { href: "/billing", label: "Billing & Plan", icon: CreditCard },
  { href: "/profile", label: "Profile", icon: User },
];

export default function TopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();

  const [menuOpen, setMenuOpen] = useState(false);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [adaModalOpen, setAdaModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [isPro, setIsPro] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile>({
    name: user?.name || "",
    email: user?.email || "",
    role: user?.role || "student",
  });

  const [documents, setDocuments] = useState<any[]>([]);
  const [topics, setTopics] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);

  // Sync user profile immediately whenever active user changes
  useEffect(() => {
    if (user) {
      setUserProfile({
        name: user.name || (user.email ? user.email.split("@")[0] : "Learner"),
        email: user.email || "",
        role: user.role || "student",
      });
    } else {
      setUserProfile({
        name: "",
        email: "",
        role: "student",
      });
      setDocuments([]);
      setTopics([]);
    }
  }, [user]);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setProfileDropdownOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Keyboard shortcut Ctrl+K / Cmd+K for global search
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (e.key === "Escape" && searchOpen) {
        setSearchOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [searchOpen]);

  // Focus search input when open
  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    } else {
      setSearchQuery("");
    }
  }, [searchOpen]);

  // Load real user plan status & searchable entities
  useEffect(() => {
    async function loadData() {
      if (!user?.id) {
        setDocuments([]);
        setTopics([]);
        return;
      }

      try {
        const sub = await api.get<{ is_pro: boolean }>(`/api/billing/subscription?user_id=${user.id}`);
        if (sub && typeof sub.is_pro === "boolean") {
          setIsPro(sub.is_pro);
        }
      } catch {
        const localPro = localStorage.getItem("anvix_is_pro");
        if (localPro === "true") setIsPro(true);
      }

      try {
        const docs = await api.get<{ count: number; documents: any[] }>(`/api/docs/library?user_id=${user.id}`);
        if (docs && Array.isArray(docs.documents)) setDocuments(docs.documents);
      } catch {}

      try {
        const overview = await api.get<any>(`/api/memory/overview?user_id=${user.id}`);
        if (overview && Array.isArray(overview.topics_breakdown)) {
          setTopics(overview.topics_breakdown);
        }
      } catch {}
    }

    loadData();

    const handleAuthChange = () => {
      loadData();
    };
    window.addEventListener("anvix:auth_changed", handleAuthChange);
    return () => window.removeEventListener("anvix:auth_changed", handleAuthChange);
  }, [user?.id]);

  const handleLogout = async () => {
    setProfileDropdownOpen(false);
    await logout();
  };

  const current = NAV_ITEMS.find(
    (item) =>
      item.href === pathname ||
      (item.href !== "/home" && pathname.startsWith(item.href + "/"))
  );

  const filteredDocs = searchQuery.trim()
    ? documents.filter(
        (d) =>
          (d.filename || d.title || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
          (d.subject || "").toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  const filteredTopics = searchQuery.trim()
    ? topics.filter(
        (t) =>
          (t.name || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
          (t.subject || "").toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  return (
    <>
      <header className="h-16 bg-[#fff7e8] flex items-center justify-between px-4 md:px-6 sticky top-0 z-30 border-b-[2.5px] border-[#1d1b2e]">
        {/* Mobile logo */}
        <div className="flex items-center gap-3 md:hidden">
          <Link href="/" className="flex items-center gap-2">
            <AnvixIcon size={20} />
          </Link>
          <span className="text-[13px] font-bold uppercase tracking-wider text-[#5b5670]">
            {current?.label ?? "Anvix"}
          </span>
        </div>

        {/* Desktop breadcrumb */}
        <div className="hidden md:flex items-center gap-2.5 text-[13px]">
          <span className="text-[#1d1b2e] font-bold tracking-tight font-display text-sm">{current?.label ?? "Dashboard"}</span>
          <span className="text-[#5b5670]">/</span>
          <span className="text-[#5b5670] text-xs font-semibold">Adaptive Learning Twin</span>
        </div>

        {/* Right actions: Plan, Upgrade, Search, Notifications, Profile Menu */}
        <div className="flex items-center gap-2 md:gap-2.5">
          {/* Subscription Status Badge */}
          <Link href={isPro ? "/billing" : "/pricing"} id="header-subscription-badge">
            <Badge
              variant={isPro ? "brand" : "neutral"}
              size="sm"
              icon={<span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse shrink-0" />}
            >
              {isPro ? "PRO ACTIVE" : "FREE PLAN"}
            </Badge>
          </Link>

          {!isPro && (
            <Link
              href="/pricing"
              id="header-upgrade-btn"
              className={buttonVariants({ variant: "brand", size: "sm", className: "hidden sm:inline-flex" })}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Upgrade</span>
            </Link>
          )}

          {/* ADA Voice Assistant Trigger */}
          <Button
            variant="secondary"
            size="sm"
            icon={<Mic className="w-3.5 h-3.5 text-[#000000]" />}
            onClick={() => setAdaModalOpen(true)}
            id="header-ada-voice-btn"
            className="relative font-medium"
            title="Ask ADA Voice Assistant"
          >
            <span className="hidden sm:inline">ADA</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#000000] animate-pulse" />
          </Button>

          {/* Search Trigger */}
          <IconButton
            variant="secondary"
            size="sm"
            icon={<Search className="w-4 h-4" />}
            onClick={() => setSearchOpen(true)}
            id="header-search-btn"
            aria-label="Open Workspace Search (Ctrl+K)"
            title="Search Workspace (Ctrl+K)"
          />

          {/* Notifications Popover */}
          <div className="relative" ref={notifRef}>
            <IconButton
              variant="secondary"
              size="sm"
              icon={<Bell className="w-4 h-4" />}
              onClick={() => setNotifOpen((prev) => !prev)}
              id="header-notifications-btn"
              aria-label="Notifications"
            />
            {notifications.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#000000] pointer-events-none shadow-[0_0_6px_rgba(0,0,0,0.8)]" />
            )}

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-xl bg-[#ffffff] border-2 border-[#000000] shadow-[4px_4px_0px_#000000] p-3 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#e4e4e7]">
                  <h4 className="text-[13px] font-semibold text-[#000000] font-display">Notifications</h4>
                  <span className="text-[10px] uppercase font-mono tracking-wider text-[#52525b]">
                    {notifications.length} Unresolved
                  </span>
                </div>

                <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
                  {notifications.length > 0 ? (
                    notifications.map((n) => (
                      <Link
                        key={n.id}
                        href={n.link}
                        onClick={() => setNotifOpen(false)}
                        className="block p-2.5 rounded-lg bg-[#ffffff] border border-[#000000] hover:shadow-[2px_2px_0px_#000000] transition-all text-left"
                      >
                        <div className="flex items-start gap-2">
                          {n.type === "revision" ? (
                            <Clock className="w-3.5 h-3.5 text-[#000000] shrink-0 mt-0.5" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#16a34a] shrink-0 mt-0.5" />
                          )}
                          <div className="space-y-0.5 min-w-0">
                            <p className="text-[12px] font-medium text-[#000000] truncate">{n.title}</p>
                            <p className="text-[10px] text-[#52525b]">{n.time}</p>
                          </div>
                        </div>
                      </Link>
                    ))
                  ) : (
                    <div className="py-6 text-center text-xs text-[#52525b] space-y-1">
                      <CheckCircle2 className="w-6 h-6 text-[#16a34a] mx-auto mb-1" />
                      <p>No new notifications</p>
                      <p className="text-[10px] text-[#52525b]/70">You are all caught up with your study goals.</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Profile Dropdown Menu */}
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setProfileDropdownOpen((prev) => !prev)}
              id="header-user-profile-btn"
              className="h-8 flex items-center gap-2 px-2 rounded-lg bg-[#ffffff] border border-[#000000] hover:shadow-[1px_1px_0px_#000000] transition-all text-[#000000]"
              aria-label="User profile menu"
            >
              <div className="w-5 h-5 rounded bg-[#000000] border border-[#000000] flex items-center justify-center text-white text-[11px] font-bold">
                {userProfile.name ? userProfile.name.charAt(0) : "D"}
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-[#52525b] shrink-0" />
            </button>

            {profileDropdownOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-xl bg-[#ffffff] border-2 border-[#000000] shadow-[4px_4px_0px_#000000] p-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                <div className="px-3 py-2 border-b border-[#e4e4e7] mb-1">
                  <p className="text-[13px] font-semibold text-[#000000] truncate font-display">{userProfile.name}</p>
                  <p className="text-[11px] text-[#52525b] truncate">{userProfile.email}</p>
                  <span className="inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] uppercase tracking-wider font-semibold bg-[#000000] text-white border border-[#000000]">
                    {isPro ? "Pro Plan" : "Free Plan"}
                  </span>
                </div>

                <div className="space-y-0.5">
                  <Link
                    href="/profile"
                    onClick={() => setProfileDropdownOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-[#52525b] hover:text-[#000000] hover:bg-[#f4f4f5] transition-colors"
                  >
                    <User className="w-3.5 h-3.5 text-[#52525b]" />
                    <span>Profile</span>
                  </Link>
                  <Link
                    href="/profile?tab=api-keys"
                    onClick={() => setProfileDropdownOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-[#52525b] hover:text-[#000000] hover:bg-[#f4f4f5] transition-colors"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[#52525b]" />
                    <span>My API Keys (BYOK)</span>
                  </Link>
                  <Link
                    href="/profile?tab=settings"
                    onClick={() => setProfileDropdownOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-[#52525b] hover:text-[#000000] hover:bg-[#f4f4f5] transition-colors"
                  >
                    <Settings className="w-3.5 h-3.5 text-[#52525b]" />
                    <span>Settings</span>
                  </Link>
                  <Link
                    href="/billing"
                    onClick={() => setProfileDropdownOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-[#52525b] hover:text-[#000000] hover:bg-[#f4f4f5] transition-colors"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-[#52525b]" />
                    <span>Billing &amp; Plan</span>
                  </Link>
                </div>

                <div className="pt-1 mt-1 border-t border-[#e4e4e7]">
                  <button
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-[#dc2626] hover:bg-[#dc2626]/10 transition-colors text-left font-semibold"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Mobile menu trigger */}
          <IconButton
            variant="secondary"
            size="sm"
            icon={menuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Toggle menu"
            className="md:hidden"
          />
        </div>
      </header>

      {/* Global Real-Time Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-[#ffffff] border-2 border-[#000000] shadow-[6px_6px_0px_#000000] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Search Input Bar */}
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#000000] bg-[#ffffff]">
              <Search className="w-5 h-5 text-[#000000] shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search documents, topics, questions, concepts... (Esc to close)"
                className="w-full bg-transparent text-[#000000] placeholder:text-[#52525b]/60 focus:outline-none text-sm font-medium"
              />
              <IconButton
                variant="ghost"
                size="sm"
                icon={<X className="w-4 h-4" />}
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
              />
            </div>

            {/* Results Body */}
            <div className="max-h-96 overflow-y-auto p-3 space-y-4">
              {searchQuery.trim() === "" ? (
                <div className="py-8 text-center text-[#4f3f31] text-xs space-y-2">
                  <Search className="w-8 h-8 text-[#4f3f31]/40 mx-auto" />
                  <p>Type keywords to search your documents and Cognitive Twin concepts.</p>
                  <p className="text-[11px] text-[#4f3f31]/60">MSBTE K-Scheme topics, study notes, and uploaded material.</p>
                </div>
              ) : filteredDocs.length === 0 && filteredTopics.length === 0 ? (
                <div className="py-8 text-center text-[#4f3f31] text-xs space-y-2">
                  <AlertCircle className="w-6 h-6 text-[#4f3f31]/40 mx-auto" />
                  <p>No matching documents or topics found for &ldquo;{searchQuery}&rdquo;</p>
                </div>
              ) : (
                <>
                  {filteredDocs.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-black font-mono px-2">
                        Documents ({filteredDocs.length})
                      </span>
                      {filteredDocs.map((doc) => (
                        <Link
                          key={doc.id}
                          href={`/study?docId=${doc.id}`}
                          onClick={() => setSearchOpen(false)}
                          className="flex items-center justify-between p-2.5 rounded-lg bg-white border-2 border-black hover:shadow-[2px_2px_0px_#000000] transition-all text-sm group"
                        >
                          <div className="flex items-center gap-2.5 truncate">
                            <FileText className="w-4 h-4 text-black shrink-0" />
                            <span className="font-medium text-black truncate">{doc.filename || doc.title || "Untitled"}</span>
                            {doc.subject && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] bg-zinc-100 text-zinc-700">
                                {doc.subject}
                              </span>
                            )}
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 text-zinc-500 group-hover:text-black transition-colors shrink-0" />
                        </Link>
                      ))}
                    </div>
                  )}

                  {filteredTopics.length > 0 && (
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-black font-mono px-2">
                        Cognitive Twin Topics ({filteredTopics.length})
                      </span>
                      {filteredTopics.map((topic) => (
                        <Link
                          key={topic.name}
                          href={`/study?topic=${encodeURIComponent(topic.name)}`}
                          onClick={() => setSearchOpen(false)}
                          className="flex items-center justify-between p-2.5 rounded-lg bg-white border-2 border-black hover:shadow-[2px_2px_0px_#000000] transition-all text-sm group"
                        >
                          <div className="flex items-center gap-2.5 truncate">
                            <BookOpen className="w-4 h-4 text-black shrink-0" />
                            <div className="truncate">
                              <span className="font-medium text-black">{topic.name}</span>
                              <span className="text-xs text-zinc-500 ml-2">({topic.subject})</span>
                            </div>
                          </div>
                          <span className="text-xs text-zinc-500 group-hover:text-black transition-colors shrink-0">
                            Retention: {topic.retention ?? topic.mastery ?? topic.retention_score ?? topic.score ?? 0}%
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile drawer navigation */}
      {menuOpen && (
        <div className="md:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-sm" onClick={() => setMenuOpen(false)}>
          <div
            className="w-64 h-full bg-white border-r-2 border-black flex flex-col p-4 animate-in slide-in-from-left duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b-2 border-black mb-4">
              <div className="flex items-center gap-2">
                <AnvixLogo size={20} />
              </div>
              <IconButton
                variant="ghost"
                size="sm"
                icon={<X className="w-4 h-4" />}
                onClick={() => setMenuOpen(false)}
                aria-label="Close menu"
              />
            </div>

            <div className="flex-1 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className={`flex items-center gap-3 h-10 px-3.5 rounded-xl text-sm font-medium transition-all ${
                      active
                        ? "bg-black text-white border-2 border-black shadow-[2px_2px_0px_#000000] font-bold font-display"
                        : "text-zinc-600 hover:text-black hover:bg-zinc-100"
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 stroke-[2] ${active ? "text-white" : "text-zinc-600"}`} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>

            <div className="pt-4 border-t-2 border-black">
              <Button
                variant="destructive"
                size="sm"
                fullWidth
                icon={<LogOut className="w-3.5 h-3.5" />}
                onClick={handleLogout}
              >
                Sign Out
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ADA Voice Assistant Modal */}
      <AdaAssistantModal open={adaModalOpen} onClose={() => setAdaModalOpen(false)} />
    </>
  );
}
