import { router } from 'expo-router';

import { Screen } from '../../src/components';
import { FundForm } from '../../src/components/FundForm';
import { addFund } from '../../src/db/household';
import { getDeviceId } from '../../src/sync/household';

export default function NewFundScreen() {
  return (
    <Screen title="Add a fund" back="back">
      <FundForm
        saveLabel="Save fund"
        allowKind
        onSave={async (v) => {
          const ownerId = v.kind === 'guilt_free' ? await getDeviceId() : null;
          addFund({ ...v, ownerId });
          router.back();
        }}
      />
    </Screen>
  );
}
