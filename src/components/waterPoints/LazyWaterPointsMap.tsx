import React, { Suspense } from 'react';
import LoadingMap from '@/components/LoadingMap';

const WaterPointsMap = React.lazy(() => import('./WaterPointsMap'));

type LazyWaterPointsMapProps = React.ComponentProps<typeof import('./WaterPointsMap').default>;

const LazyWaterPointsMap: React.FC<LazyWaterPointsMapProps> = (props) => (
  <Suspense fallback={<LoadingMap />}>
    <WaterPointsMap {...props} />
  </Suspense>
);

export default LazyWaterPointsMap;
