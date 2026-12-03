/**
 * Text as the on-device reader returns it for a made-up Keells e-bill (not a real bill).
 * Includes the quirks seen on a real screenshot: a row number joined to its code (4110200),
 * a garbled code (9150m), a quantity without its decimal point (20), a wrapped description
 * (900ML), and stray text from the Nexus card beside the bill.
 */
export const BILL_TEXT = `Keells E-Bills 14 Nov
Bill Date : 14-Nov-2026
Billed Time : 10:15:00
Billed Store : [TE - Sample 1  Hello
Bill No : 1000001
Your bill for this transaction: 2,115.00
# Item Description Qty Price Amount
1 935008 CHICKEN FULL BREAST SKINLESS 0.600 2,000.00 1,200.00
2 110200 HIGHLAND FULL CREAM UHT MILK PKT 1.0 450.00 450.00
900ML
Points Balance Change money
3 9150m TOMATOES 0.500 600.00 300.00
4110200 MALIBAN CREAM CRACKER BUDDY 1.0 400.00 400.00
5 77777 Large Polythene Bag 20 5.00 10.00
Discounts
NTB | 25% off on Fresh Rs: 185.00
Nexus 20% | fresh November W03
3 915016 20.00% Dis Rs: 60.00
Total Gross Amount 2,360.00
Total Net Amount 2,115.00
Credit Card 2,115.00`;

/** A second screenshot of the same long bill, overlapping item 5. */
export const BILL_TEXT_PART_2 = `5 77777 Large Polythene Bag 2.0 5.00 10.00
6 914021 KEKIRI 0.396 250.00 99.00
Total Gross Amount 2,459.00
Total Net Amount 2,214.00`;
