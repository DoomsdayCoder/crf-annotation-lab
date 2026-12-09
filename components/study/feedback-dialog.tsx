"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { StarIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  getGuestId,
  isSurveyOpen,
  loadSurvey,
  saveSurvey,
  setSurveyOpen,
  subscribeStudy,
} from "@/lib/crf-lab/study";

/**
 * The feedback survey: a 1-5 star rating and two text boxes. Mounted once in
 * app/layout.tsx. It opens by itself after a big enough Free submission
 * (crf-annotation-panel.tsx) and from the navbar's "Give feedback" button.
 * Also gives this browser its guest ID on the first visit.
 */
export function FeedbackDialog() {
  const open = useSyncExternalStore(subscribeStudy, isSurveyOpen, () => false);

  useEffect(() => {
    getGuestId();
  }, []);

  return (
    <Dialog open={open} onOpenChange={setSurveyOpen}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-2xl gap-5 overflow-y-auto p-8">
        {/* Remounted on every open, so it starts from the saved answers. */}
        {open && <FeedbackForm />}
      </DialogContent>
    </Dialog>
  );
}

function FeedbackForm() {
  const [saved] = useState(loadSurvey);
  const [rating, setRating] = useState(saved?.rating ?? 0);
  const [liked, setLiked] = useState(saved?.liked ?? "");
  const [disliked, setDisliked] = useState(saved?.disliked ?? "");

  function submit() {
    if (rating < 1) return;
    saveSurvey({ rating, liked: liked.trim(), disliked: disliked.trim() });
    setSurveyOpen(false);
    toast("Thanks for your feedback!");
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-xl">How was the CRF Annotation Lab?</DialogTitle>
        <DialogDescription className="text-sm">It takes a minute and helps improve the lab.</DialogDescription>
      </DialogHeader>

      <div role="radiogroup" aria-label="Rating" className="flex gap-1.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={rating === star}
            aria-label={`${star} ${star === 1 ? "star" : "stars"}`}
            className="rounded-sm p-0.5 text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            onClick={() => setRating(star)}
          >
            <StarIcon className={cn("size-10", star <= rating ? "fill-current" : "text-muted-foreground")} />
          </button>
        ))}
      </div>

      <label className="flex flex-col gap-2 text-sm font-semibold">
        What did you like?
        <Textarea className="min-h-40 px-3 py-2.5 text-base md:text-base/normal" value={liked} onChange={(e) => setLiked(e.target.value)} maxLength={1000} />
      </label>
      <label className="flex flex-col gap-2 text-sm font-semibold">
        What didn&apos;t you like?
        <Textarea className="min-h-40 px-3 py-2.5 text-base md:text-base/normal" value={disliked} onChange={(e) => setDisliked(e.target.value)} maxLength={1000} />
      </label>

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={() => setSurveyOpen(false)}>
          Not now
        </Button>
        <Button type="button" disabled={rating < 1} onClick={submit}>
          Send feedback
        </Button>
      </DialogFooter>
    </>
  );
}
