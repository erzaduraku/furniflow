import { isDecimalText } from "@/lib/money/decimal";

export const CARD = "rounded-[14px] border bg-card";
export const FIELD = "h-[46px] rounded-[10px] bg-card text-[15px]";
export const validNumber = (v: string | null | undefined) => v !== null && v !== undefined && v.trim() !== "" && isDecimalText(v);
