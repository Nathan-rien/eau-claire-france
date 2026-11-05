import { AMAZON_AFFILIATE_TAG, AFFILIATE_PRODUCTS, getAmazonUrl } from '@/config/affiliateProducts';

describe('Amazon affiliate tag', () => {
  it('uses the real tag infoeau-21', () => {
    expect(AMAZON_AFFILIATE_TAG).toBe('infoeau-21');
  });

  it('adds tag=infoeau-21 to every product link', () => {
    for (const p of AFFILIATE_PRODUCTS) {
      expect(getAmazonUrl(p)).toContain('tag=infoeau-21');
    }
  });
});
