/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {ErrorBoundary} from './components/ErrorBoundary';
import {DashboardApp} from './dashboard/DashboardApp';

export default function App() {
  return (
    <ErrorBoundary>
      <DashboardApp />
    </ErrorBoundary>
  );
}
