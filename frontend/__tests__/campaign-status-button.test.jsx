import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import CampaignStatusButton from "@/components/campaign-status-button";

vi.mock("@/lib/action", () => ({
  submitCampaignForReview: vi.fn(),
}));

describe("CampaignStatusButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("offers resubmission only when admin permission is present", () => {
    const { rerender } = render(
      <CampaignStatusButton status="rejected" campaignId="campaign-1" isComplete allowResubmission={false} />,
    );

    expect(screen.queryByRole("button", { name: /save changes & resubmit/i })).toBeNull();

    rerender(
      <CampaignStatusButton status="rejected" campaignId="campaign-1" isComplete allowResubmission />,
    );

    expect(screen.getByRole("button", { name: /save changes & resubmit/i })).toBeTruthy();
  });

  test("invokes the edit-and-resubmit handler", async () => {
    const onResubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <CampaignStatusButton
        status="rejected"
        campaignId="campaign-1"
        isComplete
        allowResubmission
        onResubmit={onResubmit}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /save changes & resubmit/i }));

    await waitFor(() => expect(onResubmit).toHaveBeenCalledOnce());
  });
});
