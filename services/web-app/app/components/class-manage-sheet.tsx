import { ClassCodeInput } from '~/components/class-code-input';
import { useEffect, useRef, useState } from 'react';
import { classManageSheetShouldClose } from './class-manage-sheet-close';
import { useFetcher } from 'react-router';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '~/components/ui/sheet';
import { generateClassCode } from '~/utils/class';
import {
  currentSchoolYear,
  selectableSchoolYears,
} from '~/utils/school-year';

export type ClassManageRow = {
  id: string;
  schoolId: string;
  schoolYear: string;
  grade: string | null;
  period: string | null;
  title: string | null;
  code: string;
};

const defaultSchoolYear = () => currentSchoolYear();

const NO_PERIOD_VALUE = '__none__';
const NO_GRADE_VALUE = '__none__';

export function ClassManageSheet({
  open,
  onOpenChange,
  editingClass,
  schools,
  actionUrl = '/app/my-classes?index',
  onSuccess,
  classCreateBlockedMessage = null,
  preferredSchoolYear = null,
  classCodeUniqueEnabled = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingClass: ClassManageRow | null;
  schools: { id: string; name: string }[];
  actionUrl?: string;
  onSuccess?: () => void;
  /** When set, creating a class is disabled (free tier one-class cap). */
  classCreateBlockedMessage?: string | null;
  /** Align new-class school year with the teacher's scoped year on My Classes. */
  preferredSchoolYear?: string | null;
  classCodeUniqueEnabled?: boolean;
}) {
  const fetcher = useFetcher({
    key: editingClass ? `edit-${editingClass.id}` : 'create',
  });
  // Set only when this opening of the sheet submits. A previous success stays
  // on the fetcher, and must not close the sheet the next time it opens.
  const awaitingResult = useRef(false);
  const wasOpen = useRef(open);
  useEffect(() => {
    if (open && !wasOpen.current) awaitingResult.current = false;
    wasOpen.current = open;
  }, [open]);
  const [schoolId, setSchoolId] = useState('');
  const [schoolYear, setSchoolYear] = useState(defaultSchoolYear());
  const [grade, setGrade] = useState('');
  const [period, setPeriod] = useState('');
  const [title, setTitle] = useState('');
  const [code, setCode] = useState(generateClassCode());
  const [generatedCode, setGeneratedCode] = useState('');
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const yearChoices = selectableSchoolYears({ include: schoolYear });

  useEffect(() => {
    setSubmittedCode(null);
    if (editingClass) {
      setSchoolId(editingClass.schoolId);
      setSchoolYear(editingClass.schoolYear);
      setGrade(editingClass.grade ?? '');
      setPeriod(editingClass.period ?? '');
      setTitle(editingClass.title || '');
      setCode(editingClass.code);
      setGeneratedCode('');
      return;
    }

    setSchoolId(schools[0]?.id || '');
    setSchoolYear(preferredSchoolYear || defaultSchoolYear());
    setGrade('');
    setPeriod('');
    setTitle('');
    const next = generateClassCode();
    setCode(next); setGeneratedCode(next);
  }, [editingClass, open, schools, preferredSchoolYear]);

  useEffect(() => {
    if (
      !classManageSheetShouldClose({
        awaitingResult: awaitingResult.current,
        state: fetcher.state,
        hasData: Boolean(fetcher.data),
        hasError: Boolean(fetcher.data?.error),
      })
    ) {
      return;
    }
    awaitingResult.current = false;
    onOpenChange(false);
    onSuccess?.();
  }, [fetcher.state, fetcher.data, onOpenChange, onSuccess]);

  const createBlocked = !editingClass && Boolean(classCreateBlockedMessage);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (createBlocked) return;
    const formData = new FormData();
    formData.append('intent', editingClass ? 'edit-class' : 'create-class');
    if (editingClass) formData.append('classId', editingClass.id);
    formData.append('schoolId', schoolId);
    formData.append('schoolYear', schoolYear);
    formData.append('grade', grade);
    formData.append('period', period);
    formData.append('title', title);
    formData.append('code', code);
    if (classCodeUniqueEnabled && !editingClass && code === generatedCode) formData.append('codeWasGenerated', 'true');
    setSubmittedCode(code);
    awaitingResult.current = true;
    fetcher.submit(formData, { method: 'POST', action: actionUrl });
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{editingClass ? 'Edit Class' : 'Create Class'}</SheetTitle>
          <SheetDescription>
            {editingClass
              ? 'Update class details for your roster.'
              : 'Create a new class and add yourself as the teacher.'}
          </SheetDescription>
        </SheetHeader>

        {fetcher.data?.error ? (
          <div className="mt-4 rounded-md border border-destructive bg-destructive/10 p-3 text-sm text-destructive">
            {fetcher.data.error}
          </div>
        ) : null}

        {createBlocked ? (
          <div
            className="mt-6 rounded-md border border-border bg-muted/40 p-4"
            data-testid="class-create-blocked-callout"
          >
            <p className="text-sm font-medium">One class per free account</p>
            <p className="mt-2 text-sm text-muted-foreground">
              {classCreateBlockedMessage}
            </p>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="space-y-2">
            <Label>School</Label>
            <Select value={schoolId} onValueChange={setSchoolId} required>
              <SelectTrigger>
                <SelectValue placeholder="Select a school" />
              </SelectTrigger>
              <SelectContent>
                {schools.map((school) => (
                  <SelectItem key={school.id} value={school.id}>
                    {school.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="managed-class-code">Class Code</Label>
            <ClassCodeInput
              id="managed-class-code"
              value={code}
              onChange={setCode}
              enabled={classCodeUniqueEnabled}
              excludeClassId={editingClass?.id}
              skipLiveAvailability={
                !editingClass && Boolean(generatedCode) && code === generatedCode
              }
              error={
                fetcher.state === 'idle' &&
                submittedCode === code &&
                fetcher.data?.field === 'code'
                  ? fetcher.data.error
                  : null
              }
              onGenerate={() => {
                const next = generateClassCode();
                setCode(next);
                setGeneratedCode(next);
              }}
            />
          </div>

          <div className="space-y-2">
            <Label>School Year</Label>
            {/*
              A picked year rather than typed text: the year is what scopes
              every teacher surface, and one typo used to be enough to hide a
              class from the teacher who just created it.
            */}
            <Select value={schoolYear} onValueChange={setSchoolYear}>
              <SelectTrigger data-testid="class-school-year">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {yearChoices.map((year) => (
                  <SelectItem key={year} value={year}>
                    {year.replace('-', '–')}
                    {year === currentSchoolYear() ? ' (current)' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Grade (optional)</Label>
              <Select
                value={grade || NO_GRADE_VALUE}
                onValueChange={(value) =>
                  setGrade(value === NO_GRADE_VALUE ? '' : value)
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Grade" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_GRADE_VALUE}>No grade</SelectItem>
                  {['K', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'].map(
                    (value) => (
                      <SelectItem key={value} value={value}>
                        {value}
                      </SelectItem>
                    )
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Period (optional)</Label>
              <Select
                value={period || NO_PERIOD_VALUE}
                onValueChange={(value) =>
                  setPeriod(value === NO_PERIOD_VALUE ? '' : value)
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Period" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_PERIOD_VALUE}>No period</SelectItem>
                  {['1', '2', '3', '4', '5', '6', '7', '8'].map((value) => (
                    <SelectItem key={value} value={value}>
                      {value}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Class Title (optional)</Label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="AP English 11"
            />
          </div>

          <div className="flex gap-2 pt-2">
            <Button type="submit" disabled={fetcher.state !== 'idle'}>
              {fetcher.state !== 'idle'
                ? 'Saving...'
                : editingClass
                  ? 'Update Class'
                  : 'Create Class'}
            </Button>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
          </div>
        </form>
        )}

        {createBlocked ? (
          <div className="mt-6 flex justify-end">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
