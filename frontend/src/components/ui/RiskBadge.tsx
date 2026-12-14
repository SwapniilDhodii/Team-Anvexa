import { RISK_LABELS } from "../../data/riskRules";
import type { RiskLevel } from "../../engine/types";
import { Icon, type IconName } from "./Icon";

interface RiskBadgeProps {
  level: RiskLevel;
  setByUser?: boolean;
}

const RISK_ICONS: Record<RiskLevel, IconName> = {
  high: "riskHigh",
  medium: "riskMedium",
  low: "riskLow"
};

/**
 * Displays High, Medium, or Low risk with a distinct icon, visible word, and border.
 */
export function RiskBadge({ level, setByUser = false }: RiskBadgeProps) {
  return (
    <span className="risk-badge-group">
      <span className={`risk-badge risk-${level}`}>
        <Icon name={RISK_ICONS[level]} size={13} className="risk-symbol" />
        <span>{RISK_LABELS[level]}</span>
      </span>
      {setByUser && <span className="risk-override-tag">Set by you</span>}
    </span>
  );
}
