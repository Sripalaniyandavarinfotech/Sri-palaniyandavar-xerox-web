import { neededPath } from "../data/needed";
import ServiceIcon from "./ServiceIcon";

const countItems = (entry) => entry.lists.reduce((n, l) => n + l.items.length, 0);

// One row per "Documents needed" page: icon, Tamil and English name, item count.
export default function DocLinks({ items }) {
  return (
    <ul className="doc-links">
      {items.map((n) => (
        <li key={n.slug}>
          <a href={neededPath(n.slug)}>
            <span className="svc-mark" aria-hidden="true"><ServiceIcon name={n.icon} /></span>
            <span className="svc-name">
              <span lang="ta">{n.ta}</span>
              <span className="en">{n.en}</span>
            </span>
            <span className="doc-count">
              {countItems(n)} {n.kind === "services" ? "services" : "documents"}
            </span>
            <span className="svc-go" aria-hidden="true">›</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
