import { useStore } from '../store';
import ActivityList from '../components/ActivityList';

export default function Activity() {
  const { activity } = useStore();

  return (
    <div>
      <div className="page-intro">
        <h2>Activity</h2>
        <p>A live timeline of events on this NØX server.</p>
      </div>
      <ActivityList events={activity} />
    </div>
  );
}
