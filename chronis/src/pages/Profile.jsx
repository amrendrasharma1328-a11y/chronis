import { Link } from 'react-router-dom';
import { Card, Head } from '../components/ui';
import { useAuth } from '../hooks/useAuth';

export default function Profile() {
  const { user } = useAuth();
  const initial = user?.email?.[0]?.toUpperCase() || '?';

  return (
    <>
      <Head title="Profile" sub="Your Chronis account." />
      <div className="cols profile-layout">
        <Card title="Account profile">
          <div className="profile-identity">
            <span className="profile-avatar" aria-hidden="true">{initial}</span>
            <div><strong>{user?.email}</strong><p>Sign-in email</p></div>
          </div>
          <p>Your email identifies your Chronis account.</p>
        </Card>
        <Card title="Privacy and data">
          <p>Review your devices, export your data, or erase events and your account.</p>
          <Link className="btn" to="/settings">Open Privacy &amp; Settings</Link>
        </Card>
      </div>
    </>
  );
}
