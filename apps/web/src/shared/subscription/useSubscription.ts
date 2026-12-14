import { useCallback, useEffect, useState } from 'react';
import {
  subscriptionsApi,
  type CreatorSubscriptionDetailDto,
} from '@cabmora/api-client';

export function useSubscription() {
  const [subscription, setSubscription] = useState<CreatorSubscriptionDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await subscriptionsApi.getMySubscription();
      setSubscription(data);
      setError(null);
    } catch {
      setError('Could not load subscription entitlements.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const hasFeature = useCallback(
    (featureKey: string): boolean => {
      if (!subscription) return true; // Avoid flicker before load; backend enforces authoritatively.
      return Boolean(subscription.features[featureKey]);
    },
    [subscription],
  );

  return { subscription, loading, error, refresh, hasFeature };
}
