import { MetadataApiClient } from 'twenty-client-sdk/metadata';
import { SystemPermissionFlag } from 'twenty-sdk/define';

import { APPLICATION_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

export const isInboxPermissionPending = async () => {
  const { findOneApplication } = await new MetadataApiClient().query({
    findOneApplication: {
      __args: { universalIdentifier: APPLICATION_UNIVERSAL_IDENTIFIER },
      pendingPermissions: { permissionFlagUniversalIdentifiers: true },
    },
  });
  return findOneApplication.pendingPermissions?.permissionFlagUniversalIdentifiers
    ?.includes(SystemPermissionFlag.AI) ?? false;
};
