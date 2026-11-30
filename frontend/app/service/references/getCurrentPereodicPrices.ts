import axios from 'axios';
import { getNgrokBypassHeaders, resolveApiBaseUrl } from '../common/getApiDomain';

export type TmzCurrentPrices = {
  firstPrice: number;
  secondPrice: number;
  thirdPrice: number;
};

/** referenceId → текущие периодические цены */
export type TmzCurrentPriceMap = Record<string, TmzCurrentPrices>;

export const getCurrentPereodicPrices = async (
  token: string | undefined,
  enterpriseId?: number | null,
): Promise<TmzCurrentPriceMap> => {
  try {
    const baseDomain = resolveApiBaseUrl();
    const config: { headers: Record<string, string> } = {
      headers: {
        Authorization: `Bearer ${token}`,
        ...getNgrokBypassHeaders(baseDomain),
      },
    };

    if (enterpriseId !== undefined && enterpriseId !== null) {
      config.headers['x-enterprise-id'] = enterpriseId.toString();
    }

    const uri = `${baseDomain}/api/pereodic/currentPrices`;
    const response = await axios.get<TmzCurrentPriceMap>(uri, config);
    return response.data ?? {};
  } catch (error) {
    console.error('Error fetching current pereodic prices:', error);
    return {};
  }
};
