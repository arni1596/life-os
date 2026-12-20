import { addDays, toDateKey, weekdayIndex } from "./dates";
import type { AppState, Blueprint, Commitment, RecurringRule } from "./types";

export const defaultBlueprint: Blueprint = {
  dayStart: "07:00",
  dayEnd: "22:00",
  basics: [
    { id: "basic-sleep", title: "Keep a sleep window" },
    { id: "basic-move", title: "Move for at least 10 minutes" },
    { id: "basic-meal", title: "Eat a real meal" },
    { id: "basic-focus", title: "Finish one focus block" },
    { id: "basic-space", title: "Reset one space" },
    { id: "basic-tomorrow", title: "Check tomorrow's first commitment" },
    { id: "basic-outside", title: "Step outside" },
  ],
  fullSteps: [
    { id: "full-walk", title: "Walk and drink water", minutes: 20, category: "personal" },
    { id: "full-work", title: "One focused work block", minutes: 50, category: "work" },
    { id: "full-study", title: "Study or review notes", minutes: 40, category: "school" },
    { id: "full-admin", title: "Handle one admin or career task", minutes: 25, category: "work" },
    { id: "full-home", title: "Reset the kitchen", minutes: 15, category: "home" },
  ],
  minimumSteps: [
    { id: "min-water", title: "Drink water and stretch", minutes: 8, category: "personal" },
    { id: "min-task", title: "Do one required task", minutes: 15, category: "work" },
    { id: "min-space", title: "Clear one surface", minutes: 7, category: "home" },
  ],
};

export const defaultRecurring: RecurringRule[] = [
  {
    id: "rec-commute",
    title: "Commute",
    category: "personal",
    start: "08:15",
    end: "08:50",
    weekdays: [1, 2, 3, 4, 5],
  },
  {
    id: "rec-work",
    title: "Client work block",
    category: "work",
    start: "09:00",
    end: "12:00",
    weekdays: [1, 2, 3, 4, 5],
  },
  {
    id: "rec-lunch",
    title: "Lunch",
    category: "personal",
    start: "12:15",
    end: "12:50",
    weekdays: [0, 1, 2, 3, 4, 5, 6],
  },
  {
    id: "rec-seminar",
    title: "Seminar",
    category: "school",
    start: "14:00",
    end: "15:30",
    weekdays: [2, 4],
  },
  {
    id: "rec-groceries",
    title: "Groceries",
    category: "home",
    start: "18:15",
    end: "19:00",
    weekdays: [3],
  },
  {
    id: "rec-family",
    title: "Call family",
    category: "personal",
    start: "19:30",
    end: "20:00",
    weekdays: [0],
  },
];

export function sampleCommitments(today: string): Commitment[] {
  const weekday = weekdayIndex(today);
  if (weekday === 0 || weekday === 6) {
    return [
      {
        id: "sample-study",
        title: "Review seminar notes",
        category: "school",
        date: today,
        start: "09:30",
        end: "11:00",
      },
      {
        id: "sample-errand",
        title: "Pharmacy pickup",
        category: "home",
        date: today,
        start: "11:15",
        end: "11:45",
      },
      {
        id: "sample-walk",
        title: "Walk by the river",
        category: "personal",
        date: today,
        start: "16:00",
        end: "16:40",
      },
    ];
  }

  return [
    {
      id: "sample-review",
      title: "Project review",
      category: "work",
      date: addDays(today, 1),
      start: "16:00",
      end: "16:45",
    },
  ];
}

export function createDemoState(today = toDateKey(new Date())): AppState {
  const state = createSampleState(today);
  return {
    ...state,
    commitments: [
      ...state.commitments.filter((item) => item.date === today),
      {
        id: "demo-morning",
        title: "Morning review",
        category: "work",
        date: today,
        start: "07:00",
        end: "09:30",
      },
      {
        id: "demo-studio",
        title: "Studio visit with a very long project name that should wrap cleanly",
        category: "work",
        date: today,
        start: "13:00",
        end: "21:30",
      },
    ],
  };
}

export function createSampleState(today = toDateKey(new Date())): AppState {
  return {
    version: 4,
    blueprint: defaultBlueprint,
    commitments: sampleCommitments(today),
    recurring: defaultRecurring,
    days: {
      [addDays(today, -1)]: {
        date: addDays(today, -1),
        mode: "minimum",
        basicsDone: {
          "basic-sleep": true,
          "basic-move": true,
          "basic-meal": true,
        },
        stepsDone: {
          "min-water": true,
          "min-task": true,
        },
        placements: {},
        movedOut: [],
        extras: [],
        durationOverrides: {},
      },
      [today]: {
        date: today,
        mode: "full",
        basicsDone: {},
        stepsDone: {},
        placements: {},
        movedOut: [],
        extras: [],
        durationOverrides: {},
      },
    },
    selectedDate: today,
    view: "today",
  };
}
