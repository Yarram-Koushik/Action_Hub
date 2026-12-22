"use client";

import React from "react";
import { Plus, Zap } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { DEFAULT_TIMEZONE } from "@/lib/constants";
import { formatReadableToday, getGreeting } from "@/lib/timezone";

export default function TodayPage() {
  const { user } = useAuth();
  const tz = user?.timezone || DEFAULT_TIMEZONE;
  const greeting = getGreeting(tz);
  const todayLabel = formatReadableToday(tz);

  function openActionModal() {
    window.dispatchEvent(new CustomEvent("actionhub:open-capture"));
  }

  return (
    <div className="flex-1 flex flex-col justify-between py-4 md:py-8">
      {/* Greeting + Today's Date */}
      <div className="space-y-1">
        <p className="text-xs font-medium text-[var(--text-muted)]">
          {todayLabel}
        </p>
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">
          {greeting}, {user?.name?.split(" ")[0] || "there"}
        </h1>
      </div>

      {/* Single Clean Centered Action Section */}
      <div className="my-auto py-10 flex flex-col items-center justify-center">
        <div className="w-full max-w-md surface-card rounded-3xl p-6 md:p-8 text-center space-y-5 shadow-sm">
          <div className="w-16 h-16 rounded-2xl bg-indigo-600/12 text-indigo-500 flex items-center justify-center mx-auto">
            <Zap className="w-8 h-8" />
          </div>

          <div className="space-y-1.5">
            <h2 className="text-lg font-semibold tracking-tight">
              What do you need to act on?
            </h2>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Paste any job link or type a task like &ldquo;Newton School exam&rdquo;. Set a time and repeat alarm so you never miss it.
            </p>
          </div>

          <button
            type="button"
            onClick={openActionModal}
            className="w-full flex items-center justify-center gap-2.5 py-4 px-6 rounded-2xl text-base font-semibold bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white shadow-md transition"
          >
            <Plus className="w-5 h-5" />
            Create Action
          </button>
        </div>
      </div>

      <div />
    </div>
  );
}
