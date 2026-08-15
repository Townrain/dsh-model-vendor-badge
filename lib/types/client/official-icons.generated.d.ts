export interface OfficialPath {
    d: string;
    fillRule?: 'evenodd' | 'nonzero' | 'inherit' | undefined;
    clipRule?: 'evenodd' | 'nonzero' | 'inherit' | undefined;
    opacity?: string;
    fill?: string;
}
export interface OfficialMark {
    viewBox: string;
    paths: OfficialPath[];
}
export declare const GENERATED_OFFICIAL: Record<string, OfficialMark>;
export declare const GENERATED_COUNT = 98;
