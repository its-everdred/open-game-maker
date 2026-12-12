import { Link } from 'react-router';
import { Icon } from '../../components/Icon';
import kit from '../glass-kit.module.css';
import { useAdminUnopenedMailCount } from './api';

export function AdminTools() {
  const { data: unopened, isError } = useAdminUnopenedMailCount();
  const count = !isError && unopened ? (unopened === 50 ? '50+' : String(unopened)) : null;
  return (
    <nav className="admin-tool-links" aria-label="Admin tools">
      <Link className="ogm-glass-row" to="/admin/builds">
        <Icon name="activity" />
        <span>All agents</span>
      </Link>
      <Link className="ogm-glass-row" to="/admin/mail" aria-label={count ? `Mail, ${count} unopened` : undefined}>
        <Icon name="mail" />
        <span>Mail</span>
        {count && <span className={kit.cnt}>{count}</span>}
      </Link>
      <Link className="ogm-glass-row" to="/admin/import">
        <Icon name="download" />
        <span>Import a game</span>
      </Link>
    </nav>
  );
}
