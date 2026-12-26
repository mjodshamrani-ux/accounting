import { RunningBalanceReview } from '@/components/running-balance-review';
import {
  SectionDerivedReview,
  type SectionDerivedReviewProps,
} from '@/components/section-derived-review';
import { SplitSectionReview } from '@/components/split-section-review';

/** The reviews for less usual sources, below the main comparison. They are one
 * piece of code of their own: the page fetches it as soon as it has opened, so
 * that the first page is lighter and work goes on without the network. */
export default function MoreReviews({
  files,
  mappings,
  scope,
  extractionRevision,
}: SectionDerivedReviewProps & { extractionRevision: string }) {
  return (
    <>
      <SectionDerivedReview files={files} mappings={mappings} scope={scope} />
      <SplitSectionReview
        files={files}
        mappings={mappings}
        scope={scope}
        extractionRevision={extractionRevision}
      />
      <RunningBalanceReview
        files={files}
        scope={scope}
        extractionRevision={extractionRevision}
      />
    </>
  );
}
