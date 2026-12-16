"use client";

import { useEffect, useRef, useState } from "react";
import { FiX, FiChevronDown, FiHelpCircle, FiCheckCircle, FiAlertTriangle } from "react-icons/fi";
import CustomCheckbox from "@/_components/UI/CustomCheckbox";
import CustomDatePicker from "@/_components/UI/CustomDatePicker";
import CustomTimePicker, { slotToMinutes } from "@/_components/UI/CustomTimePicker";
import { sendBulkBroadcastMessage } from "@/services/broadcast.service";
import { getEmailHtmlTemplate } from "./emailTemplates";

const DEFAULT_FIELDS = [
  { key: "workshopName", label: "Workshop name", type: "text", placeholder: "North Cluster Review" },
  { key: "workshopDate", label: "Workshop date", type: "date" },
  { key: "sessionTime", label: "Session time", type: "time" },
  { key: "arrivalTime", label: "Arrival time", type: "time" },
  { key: "venue", label: "Venue", type: "text", placeholder: "Andheri West" },
];

// Templates whose variables differ from the default set. `formatDate` turns the
// picker's "DD-MM-YYYY" into the text the WhatsApp template expects.
const PRIVE_REMINDER_LABEL = /^confirmation\s*\(\s*17\s+dec[a-z]*\s*\)$/i;

// Field config for a template, matched by templateName or (as a fallback) by its label.
function getTemplateConfig(templateId, templateLabel) {
  if (TEMPLATE_FIELDS[templateId]) return TEMPLATE_FIELDS[templateId];
  if (PRIVE_REMINDER_LABEL.test((templateLabel || "").trim())) return TEMPLATE_FIELDS.prive_reminder;
  return null;
}

const TEMPLATE_FIELDS = {
  prive_reminder: {
    fields: [
      { key: "authorName", label: "Author name", type: "text", placeholder: "Navin Chander" },
      { key: "workshopDate", label: "Workshop date", type: "date" },
      { key: "sessionTime", label: "Session time", type: "time" },
      { key: "arrivalTime", label: "Arrival time", type: "time" },
      { key: "venue", label: "Venue", type: "text", placeholder: "2nd floor, Tata Classroom – Taj Lands End, Mumbai." },
    ],
    formatDate: formatDayMonth,
  },
};

// Workshop date is "DD-MM-YYYY" (CustomDatePicker format).
function isToday(dateStr) {
  const now = new Date();
  const today = `${String(now.getDate()).padStart(2, "0")}-${String(now.getMonth() + 1).padStart(2, "0")}-${now.getFullYear()}`;
  return dateStr === today;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function ordinal(n) {
  if (n % 100 >= 11 && n % 100 <= 13) return `${n}th`;
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th"}`;
}

// "29-10-2026" -> "Thursday, 29th Oct" (format the WhatsApp template expects).
function formatWorkshopDate(dateStr) {
  const [d, m, y] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  if (!d || !m || !y || Number.isNaN(date.getTime())) return dateStr;
  return `${WEEKDAYS[date.getDay()]}, ${ordinal(d)} ${MONTHS[m - 1]}`;
}

const FULL_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// "15-12-2026" -> "15th December" (prive_reminder format).
function formatDayMonth(dateStr) {
  const [d, m, y] = dateStr.split("-").map(Number);
  if (!d || !m || !y || !FULL_MONTHS[m - 1]) return dateStr;
  return `${ordinal(d)} ${FULL_MONTHS[m - 1]}`;
}

// Earliest selectable time in minutes since midnight — only restricted when the workshop is today.
function getMinMinutes(dateStr) {
  if (!isToday(dateStr)) return 0;
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function withIndianCountryCode(phone) {
  const digits = (phone || "").replace(/\D/g, "").replace(/^0+/, "");
  if (!digits) return "";
  const national = digits.length > 10 ? digits.slice(-10) : digits;
  return `+91${national}`;
}

function AttendeeSelect({ contacts, selectedNames, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const allSelected = contacts.length > 0 && selectedNames.length === contacts.length;

  const toggleAll = () => {
    onChange(allSelected ? [] : contacts.map((c) => c.name));
  };

  const toggleOne = (name) => {
    onChange(
      selectedNames.includes(name) ? selectedNames.filter((n) => n !== name) : [...selectedNames, name]
    );
  };

  const label =
    selectedNames.length === 0
      ? "Select attendee(s)"
      : selectedNames.length === contacts.length
      ? "All attendees"
      : selectedNames.join(", ");

  return (
    <div ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className={`w-full flex items-center justify-between h-[42px] px-3 rounded-[8px] border text-[13px] bg-white transition-colors cursor-pointer ${
          open ? "border-[#2563eb] ring-1 ring-[#2563eb]/30" : "border-[#d1d5db] hover:border-[#9ca3af]"
        }`}
      >
        <span className={`truncate text-left ${selectedNames.length ? "text-[#111]" : "text-[#9ca3af]"}`}>
          {label}
        </span>
        <FiChevronDown
          className={`shrink-0 text-[#6b7280] text-[16px] transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="mt-1 bg-white border border-[#e5e7eb] rounded-[10px] shadow-sm py-1.5 px-1.5 max-h-[220px] overflow-y-auto">
          {contacts.length === 0 ? (
            <div className="px-3 py-3 text-[13px] text-[#9ca3af] text-center">
              No contacts selected in Send To yet.
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={toggleAll}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] font-semibold text-[#2563eb] hover:bg-[#f9fafb] rounded-[7px] cursor-pointer"
              >
                <CustomCheckbox checked={allSelected} onChange={toggleAll} />
                Select all
              </button>
              <div className="my-1 border-t border-[#f1f5f9]" />
              {[...contacts].sort((a, b) => a.name.localeCompare(b.name)).map((c) => {
                const checked = selectedNames.includes(c.name);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleOne(c.name)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-[13px] text-left rounded-[7px] cursor-pointer ${
                      checked ? "bg-[#eff6ff] text-[#2563eb] font-medium" : "text-[#111] hover:bg-[#f9fafb]"
                    }`}
                  >
                    <CustomCheckbox checked={checked} onChange={() => toggleOne(c.name)} />
                    <span className="truncate">{c.name}</span>
                  </button>
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// Templates that only take the attendee name — no workshop/date/time/venue fields.
// Dated confirmation templates ("Confirmation (15 Dec)", "Confirmation (16 Dec)")
// already have those details baked into the WhatsApp template.
const NAME_ONLY_TEMPLATE_IDS = ["prive_directory"];
const NAME_ONLY_LABEL = /^confirmation\s*\(\s*\d{1,2}\s+[a-z]{3,}\s*\)$/i;

function isNameOnlyTemplate(templateId, templateLabel) {
  // Templates with their own field set always need the details pop-up,
  // even if their label looks like a dated confirmation.
  if (getTemplateConfig(templateId, templateLabel)) return false;
  return NAME_ONLY_TEMPLATE_IDS.includes(templateId) || NAME_ONLY_LABEL.test((templateLabel || "").trim());
}

export default function ConfirmSendModal({ contacts, templateId, templateLabel, messageType, subject, onClose, onConfirm }) {
  const nameOnly = isNameOnlyTemplate(templateId, templateLabel);
  const templateConfig = getTemplateConfig(templateId, templateLabel);
  const FIELDS = templateConfig?.fields || DEFAULT_FIELDS;
  const formatDate = templateConfig?.formatDate || formatWorkshopDate;

  const [attendeeNames, setAttendeeNames] = useState(() => contacts.map((c) => c.name));
  const [values, setValues] = useState(() => Object.fromEntries(FIELDS.map((f) => [f.key, ""])));

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sendStatus, setSendStatus] = useState("idle"); // idle | sending | success | error
  const [sendError, setSendError] = useState("");

  const minMinutes = getMinMinutes(values.workshopDate);
  const isPastTime = (slot) => Boolean(slot) && slotToMinutes(slot) < minMinutes;

  const canSubmit =
    attendeeNames.length > 0 &&
    (nameOnly ||
      (FIELDS.every((f) => values[f.key].trim()) &&
        !isPastTime(values.sessionTime) &&
        !isPastTime(values.arrivalTime)));

  const setField = (key, val) =>
    setValues((prev) => {
      const next = { ...prev, [key]: val };
      // Switching the date to today clears any times that are now in the past.
      if (key === "workshopDate") {
        const min = getMinMinutes(val);
        ["sessionTime", "arrivalTime"].forEach((k) => {
          if (next[k] && slotToMinutes(next[k]) < min) next[k] = "";
        });
      }
      return next;
    });

  const trimmedValues = () => Object.fromEntries(FIELDS.map((f) => [f.key, (values[f.key] || "").trim()]));

  const buildPayload = () => ({
    attendeeName: attendeeNames.join(", "),
    ...trimmedValues(),
  });

  const buildTemplateVariables = () => {
    const vars = trimmedValues();
    if (vars.workshopDate) vars.workshopDate = formatDate(vars.workshopDate);
    return vars;
  };

  const handleSubmit = () => {
    if (!canSubmit) return;
    setSendStatus("idle");
    setSendError("");
    setConfirmOpen(true);
  };

  const handleFinalConfirm = async () => {
    setSendStatus("sending");
    try {
      const recipients = attendeeNames.map((name) => {
        const match = contacts.find((c) => c.name === name);
        // Messages greet by first name only ("Kavita Menon" -> "Kavita").
        const firstName = name.trim().split(/\s+/)[0] || name;
        return messageType === "email"
          ? { name: firstName, email: match?.email || "" }
          : { name: firstName, phone: withIndianCountryCode(match?.phone) };
      });

      const result = await sendBulkBroadcastMessage({
        messageType,
        templateName: templateId,
        contacts: recipients,
        templateVariables: nameOnly ? {} : buildTemplateVariables(),
        subject: messageType === "email" ? subject || "" : "",
        htmlTemplate: messageType === "email" ? getEmailHtmlTemplate(templateId) : "",
      });

      if (result?.success === false) {
        throw new Error(result?.message || "Failed to send broadcast");
      }
      setSendStatus("success");
    } catch (error) {
      console.error("sendBulkBroadcastMessage error:", error?.response || error);
      setSendError(error?.response?.data?.message || error?.message || "Failed to send broadcast");
      setSendStatus("error");
    }
  };

  const handleDone = () => {
    onConfirm(buildPayload());
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40" onClick={onClose}>
      <div
        className="bg-white rounded-[16px] w-full max-w-[480px] mx-4 shadow-xl flex flex-col max-h-[90dvh] md:max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 md:px-7 md:pt-6 pb-4 border-b border-[#f1f5f9]">
          <div>
            <h2 className="text-[22px] font-bold text-[#1a1a2e] leading-tight">Confirm details</h2>
            <p className="text-[13px] text-[#888] mt-0.5">These values fill the message before it goes out</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-[#999] hover:text-[#333] transition-colors cursor-pointer mt-1 max-md:p-2 max-md:-m-2">
            <FiX className="text-[20px]" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 md:px-7 py-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-[13px] font-semibold text-[#333] mb-1.5">Attendee name</label>
              <AttendeeSelect contacts={contacts} selectedNames={attendeeNames} onChange={setAttendeeNames} />
            </div>

            {!nameOnly && FIELDS.map((f) => (
              <div key={f.key} className={f.type === "text" ? "sm:col-span-2" : ""}>
                <label className="block text-[13px] font-semibold text-[#333] mb-1.5">{f.label}</label>
                {f.type === "date" ? (
                  <CustomDatePicker compact openUp disablePast value={values[f.key]} onChange={(v) => setField(f.key, v)} />
                ) : f.type === "time" ? (
                  <CustomTimePicker
                    compact
                    openUp
                    minMinutes={minMinutes}
                    value={values[f.key]}
                    onChange={(v) => setField(f.key, v)}
                  />
                ) : (
                  <input
                    type={f.type}
                    value={values[f.key]}
                    onChange={(e) => setField(f.key, e.target.value)}
                    onBlur={(e) => setField(f.key, e.target.value.trim())}
                    placeholder={f.placeholder}
                    className="w-full h-[42px] px-3 rounded-[8px] border border-[#d1d5db] bg-white text-[16px] md:text-[13px] text-[#111] outline-none focus:border-[#2563eb] transition-colors placeholder:text-[#9ca3af]"
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 px-5 md:px-7 py-4 border-t border-[#f1f5f9]">
          <button
            onClick={onClose}
            className="px-5 h-[42px] rounded-[8px] border border-[#d1d5db] text-[13px] font-semibold text-[#333] hover:bg-[#f9fafb] cursor-pointer transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={!canSubmit}
            className={`px-6 h-[42px] rounded-[8px] text-[13px] font-semibold transition-colors ${
              canSubmit
                ? "bg-[#2563eb] text-white hover:bg-[#1d4ed8] cursor-pointer"
                : "bg-[#e5e7eb] text-[#9ca3af] cursor-not-allowed"
            }`}
          >
            Send
          </button>
        </div>
      </div>

      {confirmOpen && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/40"
          onClick={(e) => {
            e.stopPropagation();
            if (sendStatus === "idle") setConfirmOpen(false);
          }}
        >
          <div
            className="bg-white rounded-[16px] w-full max-w-[380px] mx-4 shadow-xl p-5 md:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            {sendStatus === "idle" && (
              <>
                <div className="flex items-center gap-2 mb-1.5">
                  <FiHelpCircle className="text-[18px] text-[#2563eb]" />
                  <h3 className="text-[16px] font-bold text-[#1a1a2e]">Send these details?</h3>
                </div>
                <p className="text-[13px] text-[#666] mb-5">
                  This will confirm attendance for{" "}
                  <span className="font-semibold text-[#1a1a2e]">
                    {attendeeNames.length} attendee{attendeeNames.length === 1 ? "" : "s"}
                  </span>{" "}
                  with the details you entered.
                </p>
                <div className="flex items-center justify-end gap-3">
                  <button
                    onClick={() => setConfirmOpen(false)}
                    className="px-5 h-[38px] rounded-[8px] border border-[#d1d5db] text-[13px] font-semibold text-[#333] hover:bg-[#f9fafb] cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleFinalConfirm}
                    className="px-5 h-[38px] rounded-[8px] bg-[#2563eb] text-white text-[13px] font-semibold hover:bg-[#1d4ed8] cursor-pointer transition-colors"
                  >
                    Yes, confirm
                  </button>
                </div>
              </>
            )}

            {sendStatus === "sending" && (
              <div className="flex flex-col items-center py-3 gap-3">
                <div className="w-8 h-8 border-[3px] border-[#2563eb] border-t-transparent rounded-full animate-spin" />
                <p className="text-[13px] font-semibold text-[#333]">Sending broadcast…</p>
              </div>
            )}

            {sendStatus === "success" && (
              <div className="flex flex-col items-center py-3 gap-3">
                <FiCheckCircle className="text-[36px] text-green-500" />
                <p className="text-[15px] font-bold text-[#1a1a2e]">Broadcast sent</p>
                <p className="text-[13px] text-[#666] text-center">
                  Your message has been sent to the selected attendee{attendeeNames.length === 1 ? "" : "s"}.
                </p>
                <button
                  onClick={handleDone}
                  className="mt-2 w-full px-6 h-[38px] rounded-[8px] bg-[#2563eb] text-white text-[13px] font-semibold hover:bg-[#1d4ed8] cursor-pointer transition-colors"
                >
                  Done
                </button>
              </div>
            )}

            {sendStatus === "error" && (
              <div className="flex flex-col items-center py-3 gap-3">
                <FiAlertTriangle className="text-[32px] text-red-500" />
                <p className="text-[15px] font-bold text-[#1a1a2e]">Couldn&apos;t send broadcast</p>
                <p className="text-[13px] text-[#666] text-center">{sendError}</p>
                <div className="flex items-center gap-3 w-full mt-2">
                  <button
                    onClick={() => setConfirmOpen(false)}
                    className="flex-1 h-[38px] rounded-[8px] border border-[#d1d5db] text-[13px] font-semibold text-[#333] hover:bg-[#f9fafb] cursor-pointer transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleFinalConfirm}
                    className="flex-1 h-[38px] rounded-[8px] bg-[#2563eb] text-white text-[13px] font-semibold hover:bg-[#1d4ed8] cursor-pointer transition-colors"
                  >
                    Try again
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
