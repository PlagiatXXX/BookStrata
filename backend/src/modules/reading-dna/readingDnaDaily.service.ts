import { prisma } from "../../lib/prisma.js";
import type { DnaAxisKey } from "./archetypes.data.js";
import { DAILY_QUESTIONS, type DailyQuestionTemplate } from "./dailyQuestions.data.js";
import {
  computeDailyAdjustment,
  pickNextTemplateId,
  type DailySignals,
} from "./readingDnaDaily.logic.js";

export class DailyConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DailyConflictError";
  }
}

export type DailyAdjustment = Partial<Record<DnaAxisKey, number>>;

export type DailyStateResult =
  | {
      status: "pending";
      question: { templateId: string; text: string; options: Array<{ label: string }> };
      adjustment: DailyAdjustment;
    }
  | {
      status: "cooldown";
      lastOption: { label: string; effectText: string };
      adjustment: DailyAdjustment;
    }
  | { status: "unavailable" };

type TicketRef = { id: number; profileVersion: number };

function findTemplate(id: string | null | undefined): DailyQuestionTemplate | null {
  if (!id) return null;
  return DAILY_QUESTIONS.find((q) => q.id === id) ?? null;
}

async function loadAdjustment(ticket: TicketRef): Promise<DailyAdjustment> {
  const answers = await prisma.readingDnaDailyAnswer.findMany({
    where: { dnaId: ticket.id, profileVersion: ticket.profileVersion },
    select: { signals: true },
  });
  return computeDailyAdjustment(
    answers.map((a) => ({ signals: (a.signals ?? {}) as DailySignals })),
  );
}

async function answeredTemplateIds(ticket: TicketRef): Promise<Set<string>> {
  const answers = await prisma.readingDnaDailyAnswer.findMany({
    where: { dnaId: ticket.id, profileVersion: ticket.profileVersion },
    select: { templateId: true },
  });
  return new Set(answers.map((a) => a.templateId));
}

async function coverageByAxis(ticket: TicketRef): Promise<Record<DnaAxisKey, number>> {
  const coverage: Record<DnaAxisKey, number> = {
    storyFocus: 0, emotionalWeight: 0, pace: 0, darkness: 0, scope: 0, complexity: 0,
  };
  const answers = await prisma.readingDnaDailyAnswer.findMany({
    where: { dnaId: ticket.id, profileVersion: ticket.profileVersion },
    select: { signals: true },
  });
  for (const a of answers) {
    for (const axis of Object.keys(a.signals ?? {}) as DnaAxisKey[]) {
      coverage[axis] = (coverage[axis] ?? 0) + 1;
    }
  }
  return coverage;
}

function toPendingResult(template: DailyQuestionTemplate, adjustment: DailyAdjustment): DailyStateResult {
  return {
    status: "pending",
    question: {
      templateId: template.id,
      text: template.text,
      options: template.options.map((o) => ({ label: o.label })),
    },
    adjustment,
  };
}

async function issueNext(
  ticket: TicketRef,
  state: { issuedCount: number } | null,
  excludeTemplateId?: string,
): Promise<DailyStateResult> {
  const issuedCount = (state?.issuedCount ?? 0) + 1;
  const templateId = pickNextTemplateId({
    dnaId: ticket.id,
    profileVersion: ticket.profileVersion,
    issuedCount,
    answeredTemplateIds: await answeredTemplateIds(ticket),
    excludeTemplateId: excludeTemplateId ?? null,
    coverageByAxis: await coverageByAxis(ticket),
  });
  if (!templateId) return { status: "unavailable" };
  const template = findTemplate(templateId);
  if (!template) return { status: "unavailable" };

  await prisma.readingDnaDailyState.upsert({
    where: { dnaId: ticket.id },
    create: {
      dnaId: ticket.id, currentTemplateId: templateId, status: "pending",
      profileVersion: ticket.profileVersion, issuedCount,
    },
    update: {
      currentTemplateId: templateId, lastOptionIndex: null, status: "pending",
      profileVersion: ticket.profileVersion, issuedCount,
    },
  });
  return toPendingResult(template, await loadAdjustment(ticket));
}

export async function findTicketForDaily(
  userId: number | null,
  guestToken: string | null,
): Promise<TicketRef | null> {
  const ticket = userId
    ? await prisma.readingDna.findFirst({ where: { userId }, select: { id: true, profileVersion: true } })
    : guestToken
      ? await prisma.readingDna.findFirst({ where: { guestToken }, select: { id: true, profileVersion: true } })
      : null;
  return ticket ?? null;
}

export async function getDailyForTicket(ticket: TicketRef, localDate: string): Promise<DailyStateResult> {
  const state = await prisma.readingDnaDailyState.findUnique({ where: { dnaId: ticket.id } });

  if (!state || state.profileVersion !== ticket.profileVersion) {
    return issueNext(ticket, state);
  }
  if (state.status === "pending") {
    const template = findTemplate(state.currentTemplateId);
    if (!template) return issueNext(ticket, state);
    return toPendingResult(template, await loadAdjustment(ticket));
  }
  // answered
  if (state.lastAnswerLocalDate && localDate > state.lastAnswerLocalDate) {
    return issueNext(ticket, state);
  }
  const template = findTemplate(state.currentTemplateId);
  const option = template?.options[state.lastOptionIndex ?? 0];
  return {
    status: "cooldown",
    lastOption: option
      ? { label: option.label, effectText: option.effectText }
      : { label: "Ответ сохранён", effectText: "Следующий срез — завтра." },
    adjustment: await loadAdjustment(ticket),
  };
}

export async function answerDailyForTicket(
  ticket: TicketRef,
  input: { templateId: string; optionIndex: number; localDate: string },
): Promise<DailyStateResult> {
  const updated = await prisma.$transaction(async (tx) => {
    const state = await tx.readingDnaDailyState.findUnique({ where: { dnaId: ticket.id } });
    if (
      !state || state.status !== "pending" ||
      state.profileVersion !== ticket.profileVersion ||
      state.currentTemplateId !== input.templateId
    ) {
      throw new DailyConflictError("Вопрос уже неактуален");
    }
    const template = findTemplate(input.templateId);
    const option = template?.options[input.optionIndex];
    if (!template || !option) throw new DailyConflictError("Некорректный вариант ответа");

    await tx.readingDnaDailyAnswer.create({
      data: {
        dnaId: ticket.id,
        profileVersion: ticket.profileVersion,
        templateId: input.templateId,
        selectedOptionIndex: input.optionIndex,
        signals: option.signals,
        localDate: input.localDate,
      },
    });
    await tx.readingDnaDailyState.update({
      where: { dnaId: ticket.id },
      data: { status: "answered", lastOptionIndex: input.optionIndex, lastAnswerLocalDate: input.localDate },
    });
    return option;
  });

  return {
    status: "cooldown",
    lastOption: { label: updated.label, effectText: updated.effectText },
    adjustment: await loadAdjustment(ticket),
  };
}

export async function replaceDailyForTicket(ticket: TicketRef, _localDate: string): Promise<DailyStateResult> {
  const state = await prisma.readingDnaDailyState.findUnique({ where: { dnaId: ticket.id } });
  if (!state || state.status !== "pending" || state.profileVersion !== ticket.profileVersion) {
    throw new DailyConflictError("Нет активного вопроса для замены");
  }
  const result = await issueNext(ticket, state, state.currentTemplateId ?? undefined);
  return result.status === "unavailable" ? getDailyForTicket(ticket, _localDate) : result;
}
