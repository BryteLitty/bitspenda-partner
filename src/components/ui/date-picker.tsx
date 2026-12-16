import * as React from "react"
import { format, parse, isValid } from "date-fns"
import { CalendarIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

interface DatePickerProps {
  value?: string // ISO date string YYYY-MM-DD
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  className?: string
  fromYear?: number
  toYear?: number
  // Days that can't be picked; by default every day after today.
  isDisabled?: (day: Date) => boolean
}

export function DatePicker({
  value,
  onChange,
  placeholder = "Pick a date",
  disabled = false,
  className,
  fromYear = 1920,
  toYear = new Date().getFullYear(),
  isDisabled = (d) => d > new Date(),
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false)

  // Parse the date and validate it
  const parseDate = (dateStr: string | undefined): Date | undefined => {
    if (!dateStr) return undefined

    // Try parsing as yyyy-MM-dd
    let parsed = parse(dateStr, "yyyy-MM-dd", new Date())
    if (isValid(parsed)) return parsed

    // Try parsing as ISO string
    parsed = new Date(dateStr)
    if (isValid(parsed)) return parsed

    return undefined
  }

  const date = parseDate(value)

  const handleSelect = (selectedDate: Date | undefined) => {
    if (selectedDate) {
      onChange(format(selectedDate, "yyyy-MM-dd"))
    }
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          disabled={disabled}
          className={cn(
            "w-full justify-start text-left font-normal",
            !date && "text-muted-foreground",
            className
          )}
        >
          <CalendarIcon className="mr-2 h-4 w-4" />
          {date && isValid(date) ? format(date, "PPP") : <span>{placeholder}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={date}
          onSelect={handleSelect}
          disabled={isDisabled}
          captionLayout="dropdown"
          fromYear={fromYear}
          toYear={toYear}
          defaultMonth={date && isValid(date) ? date : undefined}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  )
}
