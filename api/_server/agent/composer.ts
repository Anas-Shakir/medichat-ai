import { formatFullDate, formatSlot } from "../lib/dates"

export function cleanText(text: string) {
  return text
    .replace(/\u2014/g, "-")
    .replace(/\u2013/g, "-")
    .replace(/—/g, "-")
    .replace(/–/g, "-")
    .trim()
}

type Lang = "en" | "roman_urdu"

export function composeUnavailable(
  lang: Lang,
  reason: string,
  alternatives: { label: string }[]
) {
  const alt =
    alternatives.length > 0
      ? alternatives.map((a, i) => `${i + 1}) ${a.label}`).join("\n")
      : lang === "roman_urdu"
        ? "Abhi koi free slot nahi mila."
        : "No free alternatives found right now."

  if (lang === "roman_urdu") {
    return cleanText(
      `${reason}\n\nQareebi free slots:\n${alt}\n\nKoi time choose karein (jaise 11:30).`
    )
  }
  return cleanText(
    `${reason}\n\nNearest free slots:\n${alt}\n\nReply with a time (e.g. 11:30) if one works.`
  )
}

export function composeConfirmBook(
  lang: Lang,
  doctorName: string,
  startIso: string
) {
  const when = formatFullDate(startIso)
  if (lang === "roman_urdu") {
    return cleanText(
      `${doctorName} ke sath ${when} free hai. Book kar dein? Confirm ya Cancel dabayein.`
    )
  }
  return cleanText(
    `${when} is free with ${doctorName}. Book this slot? Press Confirm or Cancel.`
  )
}

export function composeConfirmReschedule(
  lang: Lang,
  fromIso: string,
  toIso: string,
  doctorName: string
) {
  if (lang === "roman_urdu") {
    return cleanText(
      `${formatFullDate(toIso)} free hai (${doctorName}). Appointment ${formatSlot(fromIso)} se move karein? Confirm ya Cancel.`
    )
  }
  return cleanText(
    `${formatFullDate(toIso)} is free with ${doctorName}. Move your appointment from ${formatSlot(fromIso)}? Press Confirm or Cancel.`
  )
}

export function composeConfirmCancel(
  lang: Lang,
  doctorName: string,
  startIso: string
) {
  if (lang === "roman_urdu") {
    return cleanText(
      `${doctorName} wali appointment ${formatFullDate(startIso)} cancel karein? Confirm ya Cancel.`
    )
  }
  return cleanText(
    `Cancel your appointment with ${doctorName} on ${formatFullDate(startIso)}? Press Confirm or Cancel.`
  )
}

export function composeDone(lang: Lang, summary: string) {
  if (lang === "roman_urdu") {
    return cleanText(`Ho gaya. ${summary}`)
  }
  return cleanText(`Done. ${summary}`)
}

export function composeDenied(lang: Lang) {
  return cleanText(
    lang === "roman_urdu"
      ? "Theek hai - kuch change nahi hua."
      : "No problem - nothing was changed."
  )
}

export function composeHelp(lang: Lang) {
  if (lang === "roman_urdu") {
    return cleanText(
      'Main book, reschedule, ya cancel mein help kar sakta hoon. Maslan: "Parson busy hoon, Friday kar do" ya "Dentist Wednesday 4 baje".'
    )
  }
  return cleanText(
    'I can help you book, reschedule, or cancel. Try: "Move my appointment to Friday, same time" or "Book the dentist on Wednesday at 4".'
  )
}
