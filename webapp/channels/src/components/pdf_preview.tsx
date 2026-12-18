// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import debounce from 'lodash/debounce';
import type {PDFDocumentProxy, PDFPageProxy} from 'pdfjs-dist';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import 'pdfjs-dist/build/pdf.worker.min.mjs';
import type {RenderParameters, RenderTask} from 'pdfjs-dist/types/src/display/api';
import React from 'react';

import type {FileInfo} from '@mattermost/types/files';

import {getFileDownloadUrl} from 'mattermost-redux/utils/file_utils';

import FileInfoPreview from 'components/file_info_preview';
import LoadingSpinner from 'components/widgets/loading/loading_spinner';

import {getSiteURL} from 'utils/url';

const INITIAL_RENDERED_PAGES = 3;

export type Props = {

    /**
        * Compare file types
    */
    fileInfo: FileInfo;

    /**
        *  URL of pdf file to output and compare to update props url
    */
    fileUrl: string;
    scale: number;
    handleBgClose: (e: React.MouseEvent<Element, MouseEvent>) => void;
}

type PageRender = {
    scale: number;
    url: string;
    task: RenderTask | null;
    done: Promise<void>;
}

type State = {
    pdf: PDFDocumentProxy | null;
    pdfPages: Record<number, PDFPageProxy>;
    pdfPagesLoaded: Record<number, boolean>;
    numPages: number;
    loading: boolean;
    success: boolean;
    prevFileUrl: string;
}

export default class PDFPreview extends React.PureComponent<Props, State> {
    public pdfPagesRendered: Record<number, boolean>;
    public pdfRenders: Record<number, PageRender> = {};
    public container: React.RefObject<HTMLDivElement>;
    public parentNode: HTMLElement|null = null;
    public pdfCanvasRef: {[key: string]: React.RefObject<HTMLCanvasElement>} = {};

    constructor(props: Props) {
        super(props);

        this.pdfPagesRendered = {};
        this.container = React.createRef();

        this.state = {
            pdf: null,
            pdfPages: [],
            pdfPagesLoaded: {},
            numPages: 0,
            loading: true,
            success: false,
            prevFileUrl: '',
        };
    }

    componentDidMount() {
        this.getPdfDocument();
        if (this.container.current) {
            this.parentNode = this.container.current.parentElement;
            this.parentNode?.addEventListener('scroll', this.handleScroll);
        }
    }

    componentWillUnmount() {
        if (this.parentNode) {
            this.parentNode.removeEventListener('scroll', this.handleScroll);
        }
    }

    static getDerivedStateFromProps(props: Props, state: State) {
        if (props.fileUrl !== state.prevFileUrl) {
            return {
                pdf: null,
                pdfPages: {},
                pdfPagesLoaded: {},
                numPages: 0,
                loading: true,
                success: false,
                prevFileUrl: props.fileUrl,
            };
        }
        return null;
    }

    componentDidUpdate(prevProps: Props, prevState: State) {
        if (this.props.fileUrl !== prevProps.fileUrl) {
            this.getPdfDocument();
            this.pdfPagesRendered = {};
        }
        if (this.props.scale !== prevProps.scale) {
            this.pdfPagesRendered = {};
            if (this.state.success) {
                for (let i = 0; i < this.state.numPages; i++) {
                    this.renderPDFPage(i);
                }
            }
        }

        if (!prevState.success && this.state.success) {
            for (let i = 0; i < this.state.numPages; i++) {
                this.renderPDFPage(i);
            }
        }
    }

    downloadFile = (e: React.FormEvent) => {
        const fileDownloadUrl = this.props.fileInfo.link || getFileDownloadUrl(this.props.fileInfo.id);
        e.preventDefault();
        window.location.href = fileDownloadUrl;
    };

    isInViewport = (page: Element) => {
        const bounding = page.getBoundingClientRect();
        const viewportTop = this.container.current?.scrollTop ?? 0;
        const viewportBottom = viewportTop + (this.parentNode?.clientHeight ?? 0);
        return (
            (bounding.top >= viewportTop && bounding.top <= viewportBottom) ||
            (bounding.bottom >= viewportTop && bounding.bottom <= viewportBottom) ||
            (bounding.top <= viewportTop && bounding.bottom >= viewportBottom)
        );
    };

    renderPDFPage = async (pageIndex: number) => {
        const canvas = this.pdfCanvasRef[`pdfCanvasRef-${pageIndex}`].current;
        if (!canvas) {
            // Refs are undefined when testing
            return;
        }

        // Always render the first INITIAL_RENDERED_PAGES pages to avoid
        // problems detecting isInViewport during the open animation
        if (pageIndex >= INITIAL_RENDERED_PAGES && !this.isInViewport(canvas)) {
            return;
        }

        if (this.pdfPagesRendered[pageIndex]) {
            return;
        }

        // Chaeum: one drawing per canvas at a time. Scrolling and zooming call this again while a slow
        // (vector) page is still being drawn. The second call used to resize the canvas under the first
        // drawing and then fail ("Cannot use the same canvas during multiple render() operations"), so the
        // first drawing went on at the old scale and the page showed text many times too large.
        // A call with the same file and scale as the running one does nothing; another one cancels it,
        // waits for it to stop and only then resizes the canvas.
        const scale = this.props.scale;
        const url = this.props.fileUrl;
        const prev = this.pdfRenders[pageIndex];
        if (prev && prev.scale === scale && prev.url === url) {
            return;
        }
        const job: PageRender = {scale, url, task: null, done: Promise.resolve()};
        this.pdfRenders[pageIndex] = job;
        job.done = (async () => {
            if (prev) {
                prev.task?.cancel();
                await prev.done.catch(() => {});
            }
            if (this.pdfRenders[pageIndex] !== job) {
                return;
            }
            const page = await this.loadPage(this.state.pdf!, pageIndex);
            if (this.pdfRenders[pageIndex] !== job) {
                return;
            }
            const context = canvas.getContext('2d');
            const viewport = page.getViewport({scale});
            canvas.height = viewport.height;
            canvas.width = viewport.width;

            const renderContext = {
                canvasContext: context as object,
                viewport,
            } as RenderParameters;

            job.task = page.render(renderContext);
            await job.task.promise;
            if (this.pdfRenders[pageIndex] === job) {
                this.pdfPagesRendered[pageIndex] = true;
            }
        })();
        try {
            await job.done;
        } catch {
            // cancelled by a newer call, which draws the page instead
        } finally {
            if (this.pdfRenders[pageIndex] === job) {
                delete this.pdfRenders[pageIndex];
            }
        }
    };

    getPdfDocument = async () => {
        try {
            const pdf = await pdfjsLib.getDocument({
                url: this.props.fileUrl,
                cMapUrl: getSiteURL() + '/static/cmaps/',
                cMapPacked: true,
            }).promise;
            this.onDocumentLoad(pdf);
        } catch (err) {
            this.onDocumentLoadError(err);
        }
    };

    onDocumentLoad = (pdf: PDFDocumentProxy) => {
        this.setState({pdf, numPages: pdf.numPages});
        for (let i = 0; i < pdf.numPages; i++) {
            this.pdfCanvasRef[`pdfCanvasRef-${i}`] = React.createRef();
        }
        this.setState({loading: false, success: true});
    };

    onDocumentLoadError = (reason: string) => {
        console.log('Unable to load PDF preview: ' + reason); //eslint-disable-line no-console
        this.setState({loading: false, success: false});
    };

    loadPage = async (pdf: PDFDocumentProxy, pageIndex: number) => {
        if (this.state.pdfPagesLoaded[pageIndex]) {
            return this.state.pdfPages[pageIndex];
        }

        const page = await pdf.getPage(pageIndex + 1);

        const pdfPages = Object.assign({}, this.state.pdfPages);
        pdfPages[pageIndex] = page;

        const pdfPagesLoaded = Object.assign({}, this.state.pdfPagesLoaded);
        pdfPagesLoaded[pageIndex] = true;
        this.setState({pdfPages, pdfPagesLoaded});

        return page;
    };

    handleScroll = debounce(() => {
        if (this.state.success) {
            for (let i = 0; i < this.state.numPages; i++) {
                this.renderPDFPage(i);
            }
        }
    }, 100);

    render() {
        if (this.state.loading) {
            return (
                <div
                    ref={this.container}
                    className='view-image__loading'
                >
                    <LoadingSpinner/>
                </div>
            );
        }

        if (!this.state.success) {
            return (
                <FileInfoPreview
                    fileInfo={this.props.fileInfo}
                    fileUrl={this.props.fileUrl}
                />
            );
        }

        const pdfCanvases = [];
        for (let i = 0; i < this.state.numPages; i++) {
            pdfCanvases.push(
                <canvas
                    ref={this.pdfCanvasRef[`pdfCanvasRef-${i}`]}
                    key={'previewpdfcanvas' + i}
                />,
            );

            if (i < this.state.numPages - 1 && this.state.numPages > 1) {
                pdfCanvases.push(
                    <div
                        key={'previewpdfspacer' + i}
                        className='pdf-preview-spacer'
                    />,
                );
            }
        }

        return (
            <div
                ref={this.container}
                className='post-code'
                onClick={this.props.handleBgClose}
            >
                {pdfCanvases}
            </div>
        );
    }
}
